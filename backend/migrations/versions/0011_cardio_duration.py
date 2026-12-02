"""Cardio: entries for Cardio exercises log a duration instead of weight x reps x sets.

weight, reps and sets become nullable, log_entry gets duration_seconds, and a check makes every
entry exactly one kind: a lift (weight, reps, sets; no duration) or cardio (a duration of 1 s to
24 h; no weight, reps or sets). Existing rows are all lifts, so they already pass.

Revision ID: 0011
Revises: 0010
Create Date: 2026-12-02
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

LIFT_OR_CARDIO = (
    "(duration_seconds IS NULL AND weight IS NOT NULL AND reps IS NOT NULL AND sets IS NOT NULL)"
    " OR (duration_seconds BETWEEN 1 AND 86400 AND weight IS NULL AND reps IS NULL"
    " AND sets IS NULL)"
)


def upgrade() -> None:
    op.add_column("log_entry", sa.Column("duration_seconds", sa.Integer(), nullable=True))
    for column in ("weight", "reps", "sets"):
        op.alter_column("log_entry", column, nullable=True)
    op.create_check_constraint("log_entry_lift_or_cardio", "log_entry", LIFT_OR_CARDIO)


def downgrade() -> None:
    # Cardio entries can't be expressed without a duration column, so they go.
    op.execute("DELETE FROM log_entry WHERE duration_seconds IS NOT NULL")
    op.drop_constraint("log_entry_lift_or_cardio", "log_entry", type_="check")
    for column in ("weight", "reps", "sets"):
        op.alter_column("log_entry", column, nullable=False)
    op.drop_column("log_entry", "duration_seconds")
