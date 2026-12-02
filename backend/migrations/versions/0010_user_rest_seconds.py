"""Each user's rest interval between sets, for the rest timer on the logging form.

Saved on the account (like log_mode) so it follows the user across devices. Default 2:00;
15 s to 15 min.

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-02
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "app_user",
        sa.Column("rest_seconds", sa.Integer(), nullable=False, server_default="120"),
    )
    op.create_check_constraint(
        "app_user_rest_seconds", "app_user", "rest_seconds BETWEEN 15 AND 900"
    )


def downgrade() -> None:
    op.drop_constraint("app_user_rest_seconds", "app_user", type_="check")
    op.drop_column("app_user", "rest_seconds")
