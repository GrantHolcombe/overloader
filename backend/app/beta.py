"""Opt people in or out of beta (Settings > Beta: UI experiments).

    python -m app.beta list
    python -m app.beta add someone@example.com
    python -m app.beta remove someone@example.com

Runs against DATABASE_URL (backend/.env), like the catalog sync. Removing someone also clears
their experiment choices, so they're back on the defaults.
"""

import sys

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_engine
from app.models import User


def main(argv: list[str]) -> int:
    if (
        not argv
        or argv[0] not in {"list", "add", "remove"}
        or (argv[0] != "list" and len(argv) != 2)
    ):
        print(__doc__)
        return 2
    with Session(get_engine()) as db:
        if argv[0] == "list":
            for email in db.scalars(select(User.email).where(User.beta).order_by(User.email)):
                print(email)
            return 0
        email = argv[1].strip().lower()
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            print(f"No account for {email} (they need to sign in once first).")
            return 1
        user.beta = argv[0] == "add"
        if not user.beta:
            user.experiments = {}
        db.commit()
        print(f"{email}: beta {'on' if user.beta else 'off'}")
        return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
