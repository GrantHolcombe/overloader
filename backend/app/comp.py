"""Give someone Pro for free ("comp"), or take it back.

    python -m app.comp list
    python -m app.comp add someone@example.com
    python -m app.comp remove someone@example.com

For the owner's own account, testers and partners. A comped account is Pro with plan_source
'comp', and the Stripe webhook never changes it. Someone paying through Stripe can't be comped
until their subscription is canceled (in the Stripe dashboard), so nobody is billed for a plan
they were given. Removing only touches a comped account, never a paying one.

Runs against DATABASE_URL (backend/.env), like the catalog sync.
"""

import sys

from sqlalchemy import func, select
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
            comped = select(User.email).where(User.plan_source == "comp").order_by(User.email)
            for email in db.scalars(comped):
                print(email)
            return 0
        email = argv[1].strip().lower()
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            print(f"No account for {email} (they need to sign in once first).")
            return 1
        if argv[0] == "add":
            if user.plan_source == "stripe" and user.plan_status not in (None, "canceled"):
                print(
                    f"{email} has a Stripe subscription ({user.plan_status}). Cancel it in the "
                    "Stripe dashboard first, then comp them."
                )
                return 1
            user.plan, user.plan_source, user.plan_status = "pro", "comp", "active"
            user.plan_interval = user.plan_renews_at = user.stripe_subscription_id = None
            user.plan_cancel_at_period_end = False
        else:
            if user.plan_source != "comp":
                print(f"{email} isn't comped (plan: {user.plan}); nothing changed.")
                return 1
            user.plan, user.plan_source, user.plan_status = "free", None, None
        user.plan_updated_at = func.now()
        db.commit()
        print(f"{email}: {user.plan}{' (comp)' if user.plan_source == 'comp' else ''}")
        return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
