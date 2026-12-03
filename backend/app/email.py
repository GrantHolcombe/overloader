"""Sends sign-in codes through Resend, or prints them in dev when no key is set."""

import logging
from pathlib import Path

import httpx

from app.config import get_settings

log = logging.getLogger("pumpmap.email")


class EmailError(Exception):
    pass


def code_email(email: str, code: str, minutes: int) -> dict:
    """The Resend payload for a sign-in code. No Reply-To (Grant, 2026-12-03): after it was added,
    Gmail started filing codes under Updates, which doesn't notify, so iOS couldn't offer the code
    above the keyboard. Testing whether it's the cause; the support address stays in the text."""
    settings = get_settings()
    return {
        "from": settings.signin_email_from,
        "to": [email],
        "subject": f"{code} is your PumpMap sign-in code",
        "text": (
            f"Your PumpMap sign-in code is {code}\n\n"
            f"Enter it on the sign-in screen within {minutes} minutes. It works once.\n\n"
            "If you didn't ask to sign in, you can ignore this email; "
            "nobody can get in without the code.\n\n"
            f"Questions or problems? Write to {settings.support_email}.\n"
        ),
    }


def send_code(email: str, code: str, minutes: int) -> None:
    settings = get_settings()
    if not settings.resend_api_key:
        if settings.env == "dev":
            # Dev only: the code is a credential, so production never logs it.
            print(f"\n  DEV sign-in code for {email}: {code}\n", flush=True)
            if settings.dev_code_dir:
                # For the Playwright tests (see config.dev_code_dir).
                folder = Path(settings.dev_code_dir)
                folder.mkdir(parents=True, exist_ok=True)
                (folder / f"{email}.txt").write_text(code)
            return
        raise EmailError("RESEND_API_KEY is not set")

    res = httpx.post(
        "https://api.resend.com/emails",
        headers={
            "Authorization": f"Bearer {settings.resend_api_key}",
            "User-Agent": "pumpmap/0.1",
        },
        json=code_email(email, code, minutes),
        timeout=10,
    )
    if res.status_code >= 300:
        raise EmailError(f"Resend {res.status_code} {res.text[:200]}")
