"""Each user's default logging mode: quick (weight x reps x sets) or per set.

The Exercise screen opens in this mode for an exercise with no history. With history, the last
entry's own mode still wins (a per-set last time opens per set).

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "app_user",
        sa.Column("log_mode", sa.String(5), nullable=False, server_default="quick"),
    )
    op.create_check_constraint("app_user_log_mode", "app_user", "log_mode IN ('quick', 'sets')")


def downgrade() -> None:
    op.drop_constraint("app_user_log_mode", "app_user", type_="check")
    op.drop_column("app_user", "log_mode")
