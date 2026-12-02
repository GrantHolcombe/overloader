"""Beta testers and their UI experiment choices.

- app_user.beta: only beta users see Settings > Beta and can change experiments. Set with
  `python -m app.beta add <email>` (owner-run, like the catalog sync).
- app_user.experiments: {"after-log": "keep-flash", ...}. The app's registry
  (frontend/src/lib/experiments.ts) decides what's valid; anything unknown falls back to the
  default there.

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "app_user", sa.Column("beta", sa.Boolean, nullable=False, server_default=sa.false())
    )
    op.add_column(
        "app_user",
        sa.Column(
            "experiments",
            postgresql.JSONB,
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
    )


def downgrade() -> None:
    op.drop_column("app_user", "experiments")
    op.drop_column("app_user", "beta")
