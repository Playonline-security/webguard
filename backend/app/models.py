import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Index,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        CheckConstraint("score >= 0 AND score <= 27", name="ck_events_score"),
        CheckConstraint(
            "max_possible_score >= 0 AND max_possible_score <= 27",
            name="ck_events_max_possible_score",
        ),
        CheckConstraint("score <= max_possible_score", name="ck_events_score_le_max"),
        CheckConstraint("revision >= 1", name="ck_events_revision"),
        CheckConstraint("config_version >= 1", name="ck_events_config_version"),
        CheckConstraint(
            "risk_level IN ('none','low','medium','high','critical')",
            name="ck_events_risk_level",
        ),
        CheckConstraint(
            "action IN ('allow','warn','block')",
            name="ck_events_action",
        ),
        CheckConstraint(
            "list_match IN ('none','allowlist','blocklist')",
            name="ck_events_list_match",
        ),
        CheckConstraint("browser = 'chrome'", name="ck_events_browser"),
        Index("ix_events_occurred_at", "occurred_at"),
        Index("ix_events_domain", "domain"),
        Index("ix_events_risk_level", "risk_level"),
        Index("ix_events_action", "action"),
        Index("ix_events_installation_id", "installation_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    installation_id: Mapped[str] = mapped_column(String(128), nullable=False)
    domain: Mapped[str] = mapped_column(String(253), nullable=False)
    reduced_url: Mapped[str] = mapped_column(String(2048), nullable=False)
    path: Mapped[str] = mapped_column(String(1024), nullable=False)
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    max_possible_score: Mapped[int] = mapped_column(Integer, nullable=False)
    sensitivity: Mapped[str] = mapped_column(String(16), nullable=False)
    risk_level: Mapped[str] = mapped_column(String(16), nullable=False)
    indicators: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    critical_conditions: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    action: Mapped[str] = mapped_column(String(16), nullable=False)
    user_decision: Mapped[str | None] = mapped_column(String(16), nullable=True)
    list_match: Mapped[str] = mapped_column(
        String(16), nullable=False, default="none"
    )
    browser: Mapped[str] = mapped_column(String(16), nullable=False, default="chrome")
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    config_version: Mapped[int] = mapped_column(Integer, nullable=False)
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class Rule(Base):
    __tablename__ = "rules"
    __table_args__ = (
        CheckConstraint("weight >= 1 AND weight <= 3", name="ck_rules_weight"),
    )

    code: Mapped[str] = mapped_column(String(8), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(String(512), nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    weight: Mapped[int] = mapped_column(Integer, nullable=False)
    parameters: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class Settings(Base):
    __tablename__ = "settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    protection_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    sensitivity: Mapped[str] = mapped_column(
        String(16), nullable=False, default="balanced"
    )
    preferences: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class DomainList(Base):
    __tablename__ = "domain_lists"
    __table_args__ = (
        UniqueConstraint("domain", "list_type", name="uq_domain_lists_domain_type"),
        CheckConstraint(
            "list_type IN ('allowlist','blocklist')", name="ck_domain_lists_type"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    domain: Mapped[str] = mapped_column(String(253), nullable=False)
    list_type: Mapped[str] = mapped_column(String(16), nullable=False)
    include_subdomains: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
