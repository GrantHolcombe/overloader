"""Passkeys, with a software authenticator standing in for the phone.

The authenticator makes a real P-256 key pair and signs real WebAuthn responses ("none"
attestation, as Apple and Google passkeys send), so py_webauthn checks them for real.
"""

import hashlib
import json
import secrets
import struct
from datetime import UTC, datetime, timedelta

import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from sqlalchemy import select, text, update
from sqlalchemy.orm import Session
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url, encode_cbor

from app import passkeys
from app.db import get_engine
from app.models import WebauthnChallenge, WebauthnCredential

ORIGIN = "http://localhost:5180"
RP_ID = "localhost"


class SoftAuthenticator:
    """One passkey on one device: makes it, then signs in with it."""

    def __init__(self, sign_count_step: int = 0):
        self.key = ec.generate_private_key(ec.SECP256R1())
        self.credential_id = secrets.token_bytes(16)
        self.user_handle: bytes | None = None
        self.sign_count = 0
        self.step = sign_count_step  # 0 like Apple/Google passkeys; a security key counts up

    def _auth_data(self, flags: int, attested: bytes = b"") -> bytes:
        rp_hash = hashlib.sha256(RP_ID.encode()).digest()
        return rp_hash + bytes([flags]) + struct.pack(">I", self.sign_count) + attested

    def _client_data(self, kind: str, challenge: str, origin: str) -> bytes:
        return json.dumps(
            {"type": kind, "challenge": challenge, "origin": origin, "crossOrigin": False}
        ).encode()

    def create(self, options: dict, origin: str = ORIGIN) -> dict:
        assert options["rp"]["id"] == RP_ID
        self.user_handle = base64url_to_bytes(options["user"]["id"])
        numbers = self.key.public_key().public_numbers()
        cose = encode_cbor(
            {
                1: 2,
                3: -7,
                -1: 1,
                -2: numbers.x.to_bytes(32, "big"),
                -3: numbers.y.to_bytes(32, "big"),
            }
        )
        attested = (
            bytes(16) + struct.pack(">H", len(self.credential_id)) + self.credential_id + cose
        )
        # User present + verified, backup eligible + backed up (a synced passkey), attested data.
        auth_data = self._auth_data(0x01 | 0x04 | 0x08 | 0x10 | 0x40, attested)
        attestation = encode_cbor({"fmt": "none", "attStmt": {}, "authData": auth_data})
        client_data = self._client_data("webauthn.create", options["challenge"], origin)
        cid = bytes_to_base64url(self.credential_id)
        return {
            "id": cid,
            "rawId": cid,
            "type": "public-key",
            "response": {
                "clientDataJSON": bytes_to_base64url(client_data),
                "attestationObject": bytes_to_base64url(attestation),
                "transports": ["internal", "hybrid"],
            },
            "authenticatorAttachment": "platform",
            "clientExtensionResults": {},
        }

    def get(self, options: dict, origin: str = ORIGIN, user_handle: bytes | None = None) -> dict:
        self.sign_count += self.step
        auth_data = self._auth_data(0x01 | 0x04 | 0x08 | 0x10)
        client_data = self._client_data("webauthn.get", options["challenge"], origin)
        signature = self.key.sign(
            auth_data + hashlib.sha256(client_data).digest(), ec.ECDSA(hashes.SHA256())
        )
        cid = bytes_to_base64url(self.credential_id)
        handle = user_handle if user_handle is not None else self.user_handle
        return {
            "id": cid,
            "rawId": cid,
            "type": "public-key",
            "response": {
                "clientDataJSON": bytes_to_base64url(client_data),
                "authenticatorData": bytes_to_base64url(auth_data),
                "signature": bytes_to_base64url(signature),
                "userHandle": bytes_to_base64url(handle) if handle else None,
            },
            "clientExtensionResults": {},
        }


@pytest.fixture
def lifter(signed_in):
    return signed_in("lifter@example.com")


def add_passkey(client, headers, device=None, name="iPhone"):
    device = device or SoftAuthenticator()
    options = client.post("/api/passkeys/register/options", headers=headers).json()
    res = client.post(
        "/api/passkeys/register/verify",
        headers=headers,
        json={"credential": device.create(options), "name": name},
    )
    assert res.status_code == 201, res.text
    return device, res.json()


def sign_in(client, device, **kwargs):
    options = client.post("/api/auth/passkey/options").json()
    return client.post(
        "/api/auth/passkey/verify", json={"credential": device.get(options, **kwargs)}
    )


def test_add_a_passkey_then_sign_in_with_it(client, lifter):
    device, added = add_passkey(client, lifter)
    assert added["name"] == "iPhone"
    assert added["backed_up"] is True
    assert added["last_used_at"] is None

    res = sign_in(client, device)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["user"]["email"] == "lifter@example.com"
    me = client.get("/api/me", headers={"Authorization": f"Bearer {body['token']}"})
    assert me.json()["email"] == "lifter@example.com"

    listed = client.get("/api/passkeys", headers=lifter).json()
    assert [p["name"] for p in listed] == ["iPhone"]
    assert listed[0]["last_used_at"] is not None


def test_registration_options_ask_for_a_discoverable_passkey(client, lifter):
    device, _ = add_passkey(client, lifter)
    options = client.post("/api/passkeys/register/options", headers=lifter).json()
    assert options["rp"] == {"id": RP_ID, "name": "PumpMap"}
    assert options["authenticatorSelection"]["residentKey"] == "required"
    # The user handle is random, the same for every passkey of the account, never the email.
    assert base64url_to_bytes(options["user"]["id"]) == device.user_handle
    assert b"lifter" not in device.user_handle
    # A device that already has one isn't asked to make another.
    assert [c["id"] for c in options["excludeCredentials"]] == [
        bytes_to_base64url(device.credential_id)
    ]


def test_signin_options_list_no_accounts(client):
    options = client.post("/api/auth/passkey/options").json()
    assert options["rpId"] == RP_ID
    assert options.get("allowCredentials", []) == []


def test_two_accounts_each_sign_in_as_themselves(client, lifter, signed_in):
    other = signed_in("other@example.com")
    mine, _ = add_passkey(client, lifter)
    theirs, _ = add_passkey(client, other)
    assert sign_in(client, mine).json()["user"]["email"] == "lifter@example.com"
    assert sign_in(client, theirs).json()["user"]["email"] == "other@example.com"


def test_a_challenge_works_once(client, lifter):
    device, _ = add_passkey(client, lifter)
    options = client.post("/api/auth/passkey/options").json()
    credential = device.get(options)
    first = client.post("/api/auth/passkey/verify", json={"credential": credential})
    assert first.status_code == 200
    replay = client.post("/api/auth/passkey/verify", json={"credential": credential})
    assert replay.status_code == 401


def test_a_challenge_expires(client, lifter):
    device, _ = add_passkey(client, lifter)
    options = client.post("/api/auth/passkey/options").json()
    with Session(get_engine()) as db:
        db.execute(
            update(WebauthnChallenge).values(expires_at=datetime.now(UTC) - timedelta(seconds=1))
        )
        db.commit()
    res = client.post("/api/auth/passkey/verify", json={"credential": device.get(options)})
    assert res.status_code == 401
    assert "too long" in res.json()["detail"]


def test_a_made_up_challenge_is_refused(client, lifter):
    device, _ = add_passkey(client, lifter)
    fake = {"challenge": bytes_to_base64url(secrets.token_bytes(32))}
    res = client.post("/api/auth/passkey/verify", json={"credential": device.get(fake)})
    assert res.status_code == 401


def test_a_signin_challenge_cant_add_a_passkey(client, lifter):
    options = client.post("/api/auth/passkey/options").json()
    options["rp"] = {"id": RP_ID}
    options["user"] = {"id": bytes_to_base64url(secrets.token_bytes(32))}
    res = client.post(
        "/api/passkeys/register/verify",
        headers=lifter,
        json={"credential": SoftAuthenticator().create(options)},
    )
    assert res.status_code == 400


def test_someone_elses_registration_challenge_is_refused(client, lifter, signed_in):
    other = signed_in("other@example.com")
    options = client.post("/api/passkeys/register/options", headers=other).json()
    res = client.post(
        "/api/passkeys/register/verify",
        headers=lifter,
        json={"credential": SoftAuthenticator().create(options)},
    )
    assert res.status_code == 400


def test_another_website_cant_use_the_passkey(client, lifter):
    device, _ = add_passkey(client, lifter)
    res = sign_in(client, device, origin="https://pumpmap.example")
    assert res.status_code == 401


def test_a_wrong_signature_is_refused(client, lifter):
    device, _ = add_passkey(client, lifter)
    impostor = SoftAuthenticator()
    impostor.credential_id = device.credential_id
    impostor.user_handle = device.user_handle
    assert sign_in(client, impostor).status_code == 401


def test_a_passkey_for_the_wrong_account_is_refused(client, lifter, signed_in):
    other = signed_in("other@example.com")
    device, _ = add_passkey(client, lifter)
    theirs, _ = add_passkey(client, other)
    assert sign_in(client, device, user_handle=theirs.user_handle).status_code == 401


def test_a_counter_that_goes_backwards_is_refused(client, lifter):
    device = SoftAuthenticator(sign_count_step=1)
    add_passkey(client, lifter, device)
    assert sign_in(client, device).status_code == 200
    assert sign_in(client, device).status_code == 200
    with Session(get_engine()) as db:
        assert db.scalar(select(WebauthnCredential.sign_count)) == 2
    device.sign_count = 0  # a cloned key replaying an old count
    assert sign_in(client, device).status_code == 401


def test_the_same_passkey_cant_be_added_twice(client, lifter):
    device, _ = add_passkey(client, lifter)
    options = client.post("/api/passkeys/register/options", headers=lifter).json()
    res = client.post(
        "/api/passkeys/register/verify", headers=lifter, json={"credential": device.create(options)}
    )
    assert res.status_code == 400
    assert "already" in res.json()["detail"]


def test_a_removed_passkey_is_unknown(client, lifter):
    device, added = add_passkey(client, lifter)
    assert client.delete(f"/api/passkeys/{added['id']}", headers=lifter).status_code == 204
    res = sign_in(client, device)
    assert res.status_code == 404
    assert "email code" in res.json()["detail"]
    assert client.get("/api/passkeys", headers=lifter).json() == []


def test_rename_cleans_the_name(client, lifter):
    _, added = add_passkey(client, lifter)
    res = client.patch(
        f"/api/passkeys/{added['id']}", headers=lifter, json={"name": "  Work   laptop  "}
    )
    assert res.json()["name"] == "Work laptop"
    blank = client.patch(f"/api/passkeys/{added['id']}", headers=lifter, json={"name": "   "})
    assert blank.json()["name"] == "Passkey"


def test_only_the_owner_can_rename_or_remove(client, lifter, signed_in):
    other = signed_in("other@example.com")
    _, added = add_passkey(client, lifter)
    url = f"/api/passkeys/{added['id']}"
    assert client.patch(url, headers=other, json={"name": "Mine now"}).status_code == 404
    assert client.delete(url, headers=other).status_code == 404
    assert client.get("/api/passkeys", headers=other).json() == []
    assert client.get("/api/passkeys", headers=lifter).json()[0]["name"] == "iPhone"


def test_managing_passkeys_needs_sign_in(client):
    assert client.get("/api/passkeys").status_code == 401
    assert client.post("/api/passkeys/register/options").status_code == 401
    assert client.delete("/api/passkeys/1").status_code == 401


def test_signin_options_are_rate_limited(client, monkeypatch):
    monkeypatch.setattr(passkeys, "LIMIT_SIGNIN_IP_HOUR", 3)
    for _ in range(3):
        assert client.post("/api/auth/passkey/options").status_code == 200
    assert client.post("/api/auth/passkey/options").status_code == 429


def test_an_unreadable_response_is_a_clean_error(client):
    credential = {"id": "x", "rawId": "x", "type": "public-key", "response": {}}
    res = client.post("/api/auth/passkey/verify", json={"credential": credential})
    assert res.status_code == 401


def test_deleting_the_account_deletes_its_passkeys(client, lifter):
    device, _ = add_passkey(client, lifter)
    client.post("/api/passkeys/register/options", headers=lifter)  # a pending challenge too
    res = client.request("DELETE", "/api/me", headers=lifter, json={"email": "lifter@example.com"})
    assert res.status_code == 204
    with get_engine().connect() as conn:
        assert conn.execute(text("SELECT count(*) FROM webauthn_credential")).scalar() == 0
        assert (
            conn.execute(
                text("SELECT count(*) FROM webauthn_challenge WHERE user_id IS NOT NULL")
            ).scalar()
            == 0
        )
    assert sign_in(client, device).status_code == 404


def test_export_lists_passkeys_without_keys(client, lifter):
    add_passkey(client, lifter)
    exported = client.get("/api/me/export", headers=lifter).json()
    assert [p["name"] for p in exported["passkeys"]] == ["iPhone"]
    assert set(exported["passkeys"][0]) == {"name", "created_at", "last_used_at"}
