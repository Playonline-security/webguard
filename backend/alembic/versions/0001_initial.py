"""esquema inicial del MVP

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-02

"""
import json
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from app.seed import DEFAULT_RULES, DEFAULT_SETTINGS

revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "events",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("installation_id", sa.String(length=128), nullable=False),
        sa.Column("domain", sa.String(length=253), nullable=False),
        sa.Column("reduced_url", sa.String(length=2048), nullable=False),
        sa.Column("path", sa.String(length=1024), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("max_possible_score", sa.Integer(), nullable=False),
        sa.Column("sensitivity", sa.String(length=16), nullable=False),
        sa.Column("risk_level", sa.String(length=16), nullable=False),
        sa.Column(
            "indicators",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
        ),
        sa.Column(
            "critical_conditions",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
        ),
        sa.Column("action", sa.String(length=16), nullable=False),
        sa.Column("user_decision", sa.String(length=16), nullable=True),
        sa.Column("list_match", sa.String(length=16), nullable=False),
        sa.Column("browser", sa.String(length=16), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("config_version", sa.Integer(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("score >= 0 AND score <= 27", name="ck_events_score"),
        sa.CheckConstraint(
            "max_possible_score >= 0 AND max_possible_score <= 27",
            name="ck_events_max_possible_score",
        ),
        sa.CheckConstraint(
            "score <= max_possible_score", name="ck_events_score_le_max"
        ),
        sa.CheckConstraint("revision >= 1", name="ck_events_revision"),
        sa.CheckConstraint("config_version >= 1", name="ck_events_config_version"),
        sa.CheckConstraint(
            "risk_level IN ('none','low','medium','high','critical')",
            name="ck_events_risk_level",
        ),
        sa.CheckConstraint(
            "action IN ('allow','warn','block')", name="ck_events_action"
        ),
        sa.CheckConstraint(
            "list_match IN ('none','allowlist','blocklist')",
            name="ck_events_list_match",
        ),
        sa.CheckConstraint("browser = 'chrome'", name="ck_events_browser"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_events_occurred_at", "events", ["occurred_at"])
    op.create_index("ix_events_domain", "events", ["domain"])
    op.create_index("ix_events_risk_level", "events", ["risk_level"])
    op.create_index("ix_events_action", "events", ["action"])
    op.create_index("ix_events_installation_id", "events", ["installation_id"])

    op.create_table(
        "rules",
        sa.Column("code", sa.String(length=8), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.String(length=512), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False),
        sa.Column("weight", sa.Integer(), nullable=False),
        sa.Column(
            "parameters", postgresql.JSONB(astext_type=sa.Text()), nullable=False
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("weight >= 1 AND weight <= 3", name="ck_rules_weight"),
        sa.PrimaryKeyConstraint("code"),
    )

    op.create_table(
        "settings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("protection_enabled", sa.Boolean(), nullable=False),
        sa.Column("sensitivity", sa.String(length=16), nullable=False),
        sa.Column(
            "preferences", postgresql.JSONB(astext_type=sa.Text()), nullable=False
        ),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "domain_lists",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("domain", sa.String(length=253), nullable=False),
        sa.Column("list_type", sa.String(length=16), nullable=False),
        sa.Column("include_subdomains", sa.Boolean(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "list_type IN ('allowlist','blocklist')", name="ck_domain_lists_type"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "domain", "list_type", name="uq_domain_lists_domain_type"
        ),
    )

    for rule in DEFAULT_RULES:
        op.execute(
            sa.text(
                """
                INSERT INTO rules
                    (code, name, description, enabled, weight, parameters)
                VALUES
                    (:code, :name, :description, true, :weight,
                     CAST(:parameters AS jsonb))
                ON CONFLICT (code) DO NOTHING
                """
            ).bindparams(
                code=rule["code"],
                name=rule["name"],
                description=rule["description"],
                weight=rule["weight"],
                parameters=json.dumps(rule["parameters"]),
            )
        )
    op.execute(
        sa.text(
            """
            INSERT INTO settings
                (id, protection_enabled, sensitivity, preferences, version)
            VALUES
                (1, true, :sensitivity, CAST(:preferences AS jsonb), 1)
            ON CONFLICT (id) DO NOTHING
            """
        ).bindparams(
            sensitivity=DEFAULT_SETTINGS["sensitivity"],
            preferences=json.dumps(DEFAULT_SETTINGS["preferences"]),
        )
    )


def downgrade() -> None:
    op.drop_table("domain_lists")
    op.drop_table("settings")
    op.drop_table("rules")
    op.drop_index("ix_events_installation_id", table_name="events")
    op.drop_index("ix_events_action", table_name="events")
    op.drop_index("ix_events_risk_level", table_name="events")
    op.drop_index("ix_events_domain", table_name="events")
    op.drop_index("ix_events_occurred_at", table_name="events")
    op.drop_table("events")
