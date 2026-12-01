"""Workouts (a named group of one day's entries) and routines (saved, ordered exercise lists).

- workout: grouping is optional. log_entry.workout_id points at it; deleting a workout ungroups
  its entries (SET NULL), it never deletes them. routine_id records which routine started it.
- routine + routine_exercise: the exercises in order. Removing a custom exercise removes it
  from routines too (CASCADE); catalog exercises are never deleted, only retired.

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "routine",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column(
            "user_id", sa.Integer, sa.ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Index("routine_user", "user_id"),
    )
    op.create_table(
        "routine_exercise",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column(
            "routine_id",
            sa.Integer,
            sa.ForeignKey("routine.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("position", sa.Integer, nullable=False),
        sa.Column(
            "exercise_id",
            sa.Integer,
            sa.ForeignKey("exercise.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.UniqueConstraint("routine_id", "position", name="routine_exercise_position"),
        sa.CheckConstraint("position BETWEEN 1 AND 50", name="routine_exercise_position_range"),
    )
    op.create_table(
        "workout",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column(
            "user_id", sa.Integer, sa.ForeignKey("app_user.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("routine_id", sa.Integer, sa.ForeignKey("routine.id", ondelete="SET NULL")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Index("workout_user", "user_id"),
    )
    op.add_column(
        "log_entry",
        sa.Column("workout_id", sa.Integer, sa.ForeignKey("workout.id", ondelete="SET NULL")),
    )
    op.create_index("log_entry_workout", "log_entry", ["workout_id"])


def downgrade() -> None:
    op.drop_index("log_entry_workout", table_name="log_entry")
    op.drop_column("log_entry", "workout_id")
    op.drop_table("workout")
    op.drop_table("routine_exercise")
    op.drop_table("routine")
