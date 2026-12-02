"""Rename the API's database role from overloader_app to pumpmap_app (the app is PumpMap).

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-02

ALTER ROLE ... RENAME keeps the role's grants, default privileges and (SCRAM) password, since
they belong to the role, not its name. Connections that log in with the old name stop working,
so the API's DATABASE_URL must switch to pumpmap_app in the same release.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _rename(old: str, new: str) -> None:
    # Only when the old role exists and the new one doesn't: a database that got the role some
    # other way (or was already renamed) is left alone.
    op.execute(f"""
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{old}')
             AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{new}') THEN
            ALTER ROLE {old} RENAME TO {new};
          END IF;
        END $$;
    """)


def upgrade() -> None:
    _rename("overloader_app", "pumpmap_app")


def downgrade() -> None:
    _rename("pumpmap_app", "overloader_app")
