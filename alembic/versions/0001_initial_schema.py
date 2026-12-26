"""Initial Krikbuzz Live schema with Supabase RLS enabled.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-24
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

RLS_TABLES = (
    "users",
    "matches",
    "balls",
    "predictions",
    "chat_messages",
    "innings_summaries",
    "ask_logs",
)


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False, server_default="fan"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("email", name="uq_users_email"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "matches",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("team_a", sa.String(length=80), nullable=False),
        sa.Column("team_b", sa.String(length=80), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="live"),
        sa.Column("overs_per_innings", sa.Integer(), nullable=False, server_default="5"),
        sa.Column("game_no", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("next_seq", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "balls",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("match_id", sa.String(length=64), sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("game_no", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("innings", sa.Integer(), nullable=False),
        sa.Column("over_no", sa.Integer(), nullable=False),
        sa.Column("ball_in_over", sa.Integer(), nullable=False),
        sa.Column("is_legal", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("batter", sa.String(length=80), nullable=False),
        sa.Column("non_striker", sa.String(length=80), nullable=False),
        sa.Column("bowler", sa.String(length=80), nullable=False),
        sa.Column("runs_bat", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("extras", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("extra_type", sa.String(length=20), nullable=True),
        sa.Column("wicket", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("wicket_type", sa.String(length=32), nullable=True),
        sa.Column("player_out", sa.String(length=80), nullable=True),
        sa.Column("commentary", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("match_id", "seq", name="uq_balls_match_seq"),
    )
    op.create_index("ix_balls_match_game_seq", "balls", ["match_id", "game_no", "seq"])

    op.create_table(
        "predictions",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("match_id", sa.String(length=64), sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("game_no", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("innings", sa.Integer(), nullable=False),
        sa.Column("over_no", sa.Integer(), nullable=False),
        sa.Column("bucket", sa.String(length=16), nullable=False),
        sa.Column("points", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint(
            "user_id",
            "match_id",
            "game_no",
            "innings",
            "over_no",
            name="uq_predictions_user_match_game_innings_over",
        ),
    )
    op.create_index("ix_predictions_match_game", "predictions", ["match_id", "game_no"])

    op.create_table(
        "chat_messages",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("match_id", sa.String(length=64), sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_chat_messages_match_id_id", "chat_messages", ["match_id", "id"])

    op.create_table(
        "innings_summaries",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("match_id", sa.String(length=64), sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("game_no", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("innings", sa.Integer(), nullable=False),
        sa.Column("highlights", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("match_id", "game_no", "innings", name="uq_summaries_match_game_innings"),
    )

    op.create_table(
        "ask_logs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("match_id", sa.String(length=64), sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("question", sa.Text(), nullable=False),
        sa.Column("intent", sa.String(length=64), nullable=False),
        sa.Column("result", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_ask_logs_match_id_id", "ask_logs", ["match_id", "id"])

    # Enable Row Level Security on every table with NO public policies (Supabase lockdown).
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        for table in RLS_TABLES:
            op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY;")


def downgrade() -> None:
    op.drop_index("ix_ask_logs_match_id_id", table_name="ask_logs")
    op.drop_table("ask_logs")
    op.drop_table("innings_summaries")
    op.drop_index("ix_chat_messages_match_id_id", table_name="chat_messages")
    op.drop_table("chat_messages")
    op.drop_index("ix_predictions_match_game", table_name="predictions")
    op.drop_table("predictions")
    op.drop_index("ix_balls_match_game_seq", table_name="balls")
    op.drop_table("balls")
    op.drop_table("matches")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
