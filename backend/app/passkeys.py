"""Passkey sign-in (WebAuthn), with py_webauthn doing the cryptography.

Adding a passkey needs a signed-in user (an email code first); signing in with one needs only
the passkey. Passkeys are discoverable, so the device offers them without an email being typed.
Every ceremony gets a fresh random challenge that is deleted when it's checked (single use) and
expires after CHALLENGE_MINUTES. Sign-in options are rate limited per IP like email codes.

We store only the credential id and public key (the private key and any fingerprint or face
data never leave the device), the authenticator's counter, and a name the user can change.
"""

import json
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session
from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import base64url_to_bytes, parse_client_data_json
from webauthn.helpers.exceptions import WebAuthnException
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    AuthenticatorTransport,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from app.config import get_settings
from app.models import User, WebauthnChallenge, WebauthnCredential

CHALLENGE_MINUTES = 5
# Each visit to the sign-in screen asks for options once (for the keyboard's passkey
# suggestion), so this is roomier than the email-code limit.
LIMIT_SIGNIN_IP_HOUR = 60
NAME_LENGTH = 60
TRANSPORTS = {t.value for t in AuthenticatorTransport}


class PasskeyError(Exception):
    """A passkey that can't be used, with a message for the person."""


class UnknownPasskey(PasskeyError):
    """A passkey for no account here (removed in Settings, or the account was deleted)."""


def _now() -> datetime:
    return datetime.now(UTC)


def _new_challenge(db: Session, purpose: str, user_id: int | None, ip: str | None) -> bytes:
    now = _now()
    c = WebauthnChallenge
    db.execute(delete(c).where(c.created_at < now - timedelta(days=1)))
    challenge = secrets.token_bytes(32)
    db.add(
        c(
            challenge=challenge,
            purpose=purpose,
            user_id=user_id,
            request_ip=ip,
            expires_at=now + timedelta(minutes=CHALLENGE_MINUTES),
        )
    )
    db.commit()
    return challenge


def _take_challenge(db: Session, challenge: bytes, purpose: str, user_id: int | None) -> bool:
    """Uses up a challenge: true only once, and only while it's fresh and for this purpose."""
    c = WebauthnChallenge
    query = delete(c).where(c.challenge == challenge, c.purpose == purpose, c.expires_at > _now())
    if user_id is not None:
        query = query.where(c.user_id == user_id)
    taken = db.execute(query.returning(c.id)).one_or_none()
    db.commit()
    return taken is not None


def _challenge_of(credential: dict[str, Any]) -> bytes:
    """The challenge the browser signed, from the response's clientDataJSON."""
    try:
        client_data = base64url_to_bytes(credential["response"]["clientDataJSON"])
        return parse_client_data_json(client_data).challenge
    except (KeyError, TypeError, ValueError, WebAuthnException):
        raise PasskeyError("That passkey response wasn't readable. Try again.") from None


def signin_rate_limited(db: Session, ip: str | None) -> bool:
    if ip is None:
        return False
    c = WebauthnChallenge
    count = db.scalar(
        select(func.count()).where(
            c.purpose == "signin", c.request_ip == ip, c.created_at > _now() - timedelta(hours=1)
        )
    )
    return (count or 0) >= LIMIT_SIGNIN_IP_HOUR


def _options(opts: Any) -> dict[str, Any]:
    return json.loads(options_to_json(opts))


def registration_options(db: Session, user: User, ip: str | None) -> dict[str, Any]:
    settings = get_settings()
    if user.passkey_user_handle is None:
        user.passkey_user_handle = secrets.token_bytes(32)
        db.commit()
    existing = db.scalars(select(WebauthnCredential).where(WebauthnCredential.user_id == user.id))
    challenge = _new_challenge(db, "register", user.id, ip)
    return _options(
        generate_registration_options(
            rp_id=settings.passkey_rp,
            rp_name="PumpMap",
            user_id=user.passkey_user_handle,
            user_name=user.email,
            user_display_name=user.email,
            challenge=challenge,
            timeout=CHALLENGE_MINUTES * 60_000,
            authenticator_selection=AuthenticatorSelectionCriteria(
                resident_key=ResidentKeyRequirement.REQUIRED,
                user_verification=UserVerificationRequirement.PREFERRED,
            ),
            # The same device can't add a second passkey for this account.
            exclude_credentials=[
                PublicKeyCredentialDescriptor(
                    id=c.credential_id,
                    transports=[AuthenticatorTransport(t) for t in c.transports if t in TRANSPORTS],
                )
                for c in existing
            ],
        )
    )


def clean_name(name: str | None) -> str:
    name = " ".join((name or "").split())[:NAME_LENGTH]
    return name or "Passkey"


def register(db: Session, user: User, credential: dict[str, Any], name: str | None):
    settings = get_settings()
    challenge = _challenge_of(credential)
    if not _take_challenge(db, challenge, "register", user.id):
        raise PasskeyError("That took too long. Try adding the passkey again.")
    try:
        verified = verify_registration_response(
            credential=credential,
            expected_challenge=challenge,
            expected_rp_id=settings.passkey_rp,
            expected_origin=settings.passkey_origin_list,
        )
    except WebAuthnException:
        raise PasskeyError("That passkey couldn't be checked. Try again.") from None
    taken = db.scalar(
        select(WebauthnCredential.id).where(
            WebauthnCredential.credential_id == verified.credential_id
        )
    )
    if taken is not None:
        raise PasskeyError("That passkey is already added.")
    transports = credential.get("response", {}).get("transports") or []
    row = WebauthnCredential(
        user_id=user.id,
        credential_id=verified.credential_id,
        public_key=verified.credential_public_key,
        sign_count=verified.sign_count,
        transports=[t for t in transports if t in TRANSPORTS],
        backed_up=verified.credential_backed_up,
        name=clean_name(name),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def signin_options(db: Session, ip: str | None) -> dict[str, Any]:
    challenge = _new_challenge(db, "signin", None, ip)
    return _options(
        generate_authentication_options(
            rp_id=get_settings().passkey_rp,
            challenge=challenge,
            timeout=CHALLENGE_MINUTES * 60_000,
            user_verification=UserVerificationRequirement.PREFERRED,
        )
    )


def signin(db: Session, credential: dict[str, Any]) -> User:
    settings = get_settings()
    challenge = _challenge_of(credential)
    if not _take_challenge(db, challenge, "signin", None):
        raise PasskeyError("That took too long. Try signing in again.")
    try:
        credential_id = base64url_to_bytes(credential["rawId"])
    except (KeyError, TypeError, ValueError):
        raise PasskeyError("That passkey response wasn't readable. Try again.") from None
    row = db.scalar(
        select(WebauthnCredential).where(WebauthnCredential.credential_id == credential_id)
    )
    if row is None:
        raise UnknownPasskey(
            "That passkey isn't on a PumpMap account anymore. Sign in with an email code."
        )
    user = db.get(User, row.user_id)
    handle = credential.get("response", {}).get("userHandle")
    try:
        if handle and user and base64url_to_bytes(handle) != user.passkey_user_handle:
            raise PasskeyError("That passkey couldn't be checked. Try again.")
        verified = verify_authentication_response(
            credential=credential,
            expected_challenge=challenge,
            expected_rp_id=settings.passkey_rp,
            expected_origin=settings.passkey_origin_list,
            credential_public_key=row.public_key,
            credential_current_sign_count=row.sign_count,
        )
    except (WebAuthnException, ValueError):
        raise PasskeyError("That passkey couldn't be checked. Try again.") from None
    row.sign_count = verified.new_sign_count
    row.backed_up = verified.credential_backed_up
    row.last_used_at = _now()
    db.commit()
    assert user is not None  # the credential's user_id is a foreign key
    return user
