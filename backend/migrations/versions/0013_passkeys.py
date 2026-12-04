"""Passkeys: webauthn_credential and webauthn_challenge, and a passkey user handle on app_user.

A passkey is a key pair made on the user's device; we keep only its id and public key, plus a
name the user can change and when it was added and last used. sign_count is the authenticator's
counter (Apple and Google passkeys always send 0; a security key's must go up). The user handle
is a random 32 bytes the passkey carries instead of anything personal, the same for every
passkey of one account. Challenges are single use (deleted when checked) and expire in minutes;
the request IP is kept for the sign-in rate limit, and rows over a day old are cleared.

Revision ID: 0013
Revises: 0012
Create Date: 2026-12-03
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("app_user", sa.Column("passkey_user_handle", sa.LargeBinary()))
    op.create_unique_constraint("app_user_passkey_user_handle", "app_user", ["passkey_user_handle"])

    op.create_table(
        "webauthn_credential",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("app_user.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("credential_id", sa.LargeBinary(), nullable=False, unique=True),
        sa.Column("public_key", sa.LargeBinary(), nullable=False),
        sa.Column("sign_count", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("transports", JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("backed_up", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("last_used_at", sa.DateTime(timezone=True)),
    )

    op.create_table(
        "webauthn_challenge",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("challenge", sa.LargeBinary(), nullable=False, unique=True),
        sa.Column("purpose", sa.String(8), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("app_user.id", ondelete="CASCADE")),
        sa.Column("request_ip", sa.String(45), index=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("purpose IN ('register', 'signin')", name="webauthn_challenge_purpose"),
        # Adding a passkey is for a signed-in user; signing in is for anyone.
        sa.CheckConstraint(
            "(purpose = 'register') = (user_id IS NOT NULL)", name="webauthn_challenge_user"
        ),
    )


def downgrade() -> None:
    op.drop_table("webauthn_challenge")
    op.drop_table("webauthn_credential")
    op.drop_constraint("app_user_passkey_user_handle", "app_user", type_="unique")
    op.drop_column("app_user", "passkey_user_handle")
