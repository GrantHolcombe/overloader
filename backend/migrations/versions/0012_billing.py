"""Free and Pro plans: plan columns on app_user and the stripe_event table.

Same shape as Setups.Bike's billing schema. Everyone starts on free. plan_source says where Pro
came from: 'stripe' (a subscription) or 'comp' (given free with `python -m app.comp`, which the
Stripe webhook never changes). The plan_* columns mirror the Stripe subscription, so the API can
answer "is this user Pro?" without calling Stripe. stripe_event remembers which webhook events
were already handled, so a repeated delivery is ignored.

Revision ID: 0012
Revises: 0011
Create Date: 2026-12-03
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLUMNS = [
    sa.Column("plan", sa.String(4), nullable=False, server_default="free"),
    sa.Column("plan_source", sa.String(6)),
    sa.Column("plan_status", sa.String(20)),
    sa.Column("plan_interval", sa.String(5)),
    sa.Column("plan_renews_at", sa.DateTime(timezone=True)),
    sa.Column("plan_cancel_at_period_end", sa.Boolean(), nullable=False, server_default=sa.false()),
    sa.Column("plan_updated_at", sa.DateTime(timezone=True)),
    sa.Column("stripe_customer_id", sa.String(255)),
    sa.Column("stripe_subscription_id", sa.String(255)),
]
CHECKS = {
    "app_user_plan": "plan IN ('free', 'pro')",
    "app_user_plan_source": "plan_source IS NULL OR plan_source IN ('stripe', 'comp')",
    "app_user_plan_interval": "plan_interval IS NULL OR plan_interval IN ('month', 'year')",
    # A comp is always Pro; taking it back clears the source.
    "app_user_comp_is_pro": "plan_source IS DISTINCT FROM 'comp' OR plan = 'pro'",
}


def upgrade() -> None:
    for column in COLUMNS:
        op.add_column("app_user", column)
    for name, condition in CHECKS.items():
        op.create_check_constraint(name, "app_user", condition)
    op.create_unique_constraint("app_user_stripe_customer", "app_user", ["stripe_customer_id"])
    op.create_unique_constraint(
        "app_user_stripe_subscription", "app_user", ["stripe_subscription_id"]
    )
    op.create_table(
        "stripe_event",
        sa.Column("event_id", sa.String(255), primary_key=True),
        sa.Column("event_type", sa.String(100), nullable=False),
        sa.Column(
            "received_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )


def downgrade() -> None:
    op.drop_table("stripe_event")
    op.drop_constraint("app_user_stripe_subscription", "app_user", type_="unique")
    op.drop_constraint("app_user_stripe_customer", "app_user", type_="unique")
    for name in reversed(CHECKS):
        op.drop_constraint(name, "app_user", type_="check")
    for column in reversed(COLUMNS):
        op.drop_column("app_user", column.name)
