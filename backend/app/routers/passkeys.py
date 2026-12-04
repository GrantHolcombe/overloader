"""Passkeys: adding and managing them (signed in), and signing in with one (public).

The work is in app/passkeys.py; this file maps it to HTTP.
"""

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app import auth, passkeys
from app.auth import DB, CurrentUser
from app.models import WebauthnCredential
from app.schemas import (
    PasskeyOut,
    PasskeyRegister,
    PasskeyRename,
    PasskeySignIn,
    TokenOut,
    UserOut,
)

router = APIRouter(prefix="/api", tags=["passkeys"])


def _own(db, user, passkey_id: int) -> WebauthnCredential:
    row = db.get(WebauthnCredential, passkey_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Passkey not found")
    return row


@router.get("/passkeys")
def list_passkeys(user: CurrentUser, db: DB) -> list[PasskeyOut]:
    rows = db.scalars(
        select(WebauthnCredential)
        .where(WebauthnCredential.user_id == user.id)
        .order_by(WebauthnCredential.created_at)
    )
    return [PasskeyOut.model_validate(r) for r in rows]


@router.post("/passkeys/register/options")
def register_options(request: Request, user: CurrentUser, db: DB) -> dict:
    return passkeys.registration_options(db, user, auth.client_ip(request))


@router.post("/passkeys/register/verify", status_code=status.HTTP_201_CREATED)
def register_verify(body: PasskeyRegister, user: CurrentUser, db: DB) -> PasskeyOut:
    try:
        row = passkeys.register(db, user, body.credential.model_dump(), body.name)
    except passkeys.PasskeyError as err:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(err)) from None
    return PasskeyOut.model_validate(row)


@router.patch("/passkeys/{passkey_id}")
def rename(passkey_id: int, body: PasskeyRename, user: CurrentUser, db: DB) -> PasskeyOut:
    row = _own(db, user, passkey_id)
    row.name = passkeys.clean_name(body.name)
    db.commit()
    return PasskeyOut.model_validate(row)


@router.delete("/passkeys/{passkey_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove(passkey_id: int, user: CurrentUser, db: DB) -> None:
    db.delete(_own(db, user, passkey_id))
    db.commit()


@router.post("/auth/passkey/options")
def signin_options(request: Request, db: DB) -> dict:
    ip = auth.client_ip(request)
    if passkeys.signin_rate_limited(db, ip):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many sign-in attempts. Wait a few minutes and try again.",
        )
    return passkeys.signin_options(db, ip)


@router.post("/auth/passkey/verify")
def signin_verify(body: PasskeySignIn, db: DB) -> TokenOut:
    try:
        user = passkeys.signin(db, body.credential.model_dump())
    except passkeys.UnknownPasskey as err:
        # 404 so the app can tell the device to forget it (signalUnknownCredential).
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(err)) from None
    except passkeys.PasskeyError as err:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, str(err)) from None
    return TokenOut(token=auth.issue_token(user), user=UserOut.model_validate(user))
