import uuid
from datetime import datetime, timezone
from typing import Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)
from pydantic.alias_generators import to_camel

from .config import settings
from .normalize import normalize_domain, origin_of, validate_reduced_url

RiskLevel = Literal["none", "low", "medium", "high", "critical"]
Action = Literal["allow", "warn", "block"]
Sensitivity = Literal["low", "balanced", "high"]
ListMatch = Literal["none", "allowlist", "blocklist"]
ListType = Literal["allowlist", "blocklist"]
IndicatorCode = Literal[
    "IND01", "IND02", "IND03", "IND04", "IND05", "IND06", "IND07", "IND08", "IND09"
]
CriticalCode = Literal["CC01", "CC02", "CC03"]


class ApiModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


class EventIndicator(ApiModel):
    code: IndicatorCode
    name: str = Field(min_length=1, max_length=120)
    weight: int = Field(ge=1, le=3)
    reason: str = Field(min_length=1, max_length=512)


class CriticalCondition(ApiModel):
    code: CriticalCode
    name: str = Field(min_length=1, max_length=120)
    reason: str = Field(min_length=1, max_length=512)


class EventIn(ApiModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
        extra="forbid",
    )

    id: uuid.UUID
    installation_id: str = Field(min_length=1, max_length=128)
    domain: str = Field(min_length=1, max_length=253)
    reduced_url: str = Field(min_length=1, max_length=2048)
    path: str = Field(max_length=1024)
    score: int = Field(ge=0, le=27)
    max_possible_score: int = Field(ge=0, le=27)
    sensitivity: Sensitivity
    risk_level: RiskLevel
    indicators: list[EventIndicator] = Field(max_length=9)
    critical_conditions: list[CriticalCondition] = Field(max_length=3)
    action: Action
    user_decision: Literal["allowed", "warned", "blocked"] | None = None
    list_match: ListMatch = "none"
    browser: Literal["chrome"] = "chrome"
    occurred_at: datetime
    config_version: int = Field(ge=1)
    revision: int = Field(ge=1)

    @field_validator("domain")
    @classmethod
    def valid_domain(cls, value: str) -> str:
        normalized = normalize_domain(value)
        if normalized is None or normalized != value:
            raise ValueError("domain must be normalized")
        return value

    # La URL reducida debe coincidir con un origen autorizado y no puede
    # incluir credenciales, query ni fragmento.
    @field_validator("reduced_url")
    @classmethod
    def valid_reduced_url(cls, value: str) -> str:
        if validate_reduced_url(value) is None:
            raise ValueError("reducedUrl must be a sanitized absolute URL")
        origin = origin_of(value)
        if origin is None or origin not in settings.authorized_origin_list:
            raise ValueError("reducedUrl origin is not authorized")
        return value

    @field_validator("occurred_at")
    @classmethod
    def aware_datetime(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("occurredAt must include timezone")
        return value.astimezone(timezone.utc)

    # Estas validaciones impiden que un cliente envíe métricas incoherentes
    # con la puntuación o con las condiciones críticas.
    @model_validator(mode="after")
    def coherent(self) -> "EventIn":
        codes = [item.code for item in self.indicators]
        if len(codes) != len(set(codes)):
            raise ValueError("indicators must be unique")
        critical_codes = [item.code for item in self.critical_conditions]
        if len(critical_codes) != len(set(critical_codes)):
            raise ValueError("criticalConditions must be unique")
        expected_score = sum(item.weight for item in self.indicators)
        if self.score != expected_score:
            raise ValueError("score must equal the sum of indicator weights")
        if self.score > self.max_possible_score:
            raise ValueError("score cannot exceed maxPossibleScore")
        if self.critical_conditions:
            if self.risk_level != "critical" or self.action != "block":
                raise ValueError("critical conditions require critical risk and block")
        elif self.score == 0 and self.risk_level != "none":
            raise ValueError("zero score requires none risk")
        elif self.score > 0 and self.risk_level == "none":
            raise ValueError("positive score requires non-none risk")
        if self.list_match == "blocklist" and self.action != "block":
            raise ValueError("blocklist matches require block action")
        return self


class EventOut(EventIn):
    updated_at: datetime


class EventMutationResponse(ApiModel):
    status: Literal["created", "updated", "duplicate", "rejected"]
    id: uuid.UUID
    revision: int
    reason: str | None = None
    event: EventOut | None = None


class SyncItemResult(ApiModel):
    status: Literal["created", "updated", "duplicate", "rejected"]
    id: uuid.UUID | None = None
    revision: int | None = None
    reason: str | None = None


class SyncSummary(ApiModel):
    created: int = 0
    updated: int = 0
    duplicate: int = 0
    rejected: int = 0


class SyncResponse(ApiModel):
    results: list[SyncItemResult]
    summary: SyncSummary


class EventSyncRequest(ApiModel):
    events: list[dict[str, Any]] = Field(max_length=100)


class EventListResponse(ApiModel):
    items: list[EventOut]
    page: int
    page_size: int
    total: int
    total_pages: int


class RuleOut(ApiModel):
    code: str
    name: str
    description: str
    enabled: bool
    weight: int
    parameters: dict[str, Any]
    updated_at: datetime


class RulePatch(ApiModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
        extra="forbid",
    )

    enabled: bool | None = None
    weight: int | None = Field(default=None, ge=1, le=3)
    parameters: dict[str, Any] | None = None

    @model_validator(mode="after")
    def at_least_one(self) -> "RulePatch":
        if self.enabled is None and self.weight is None and self.parameters is None:
            raise ValueError("at least one field is required")
        return self


class SettingsOut(ApiModel):
    protection_enabled: bool
    sensitivity: Sensitivity
    preferences: dict[str, Any]
    version: int
    updated_at: datetime


class SettingsPatch(ApiModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
        extra="forbid",
    )

    protection_enabled: bool | None = None
    sensitivity: Sensitivity | None = None
    preferences: dict[str, Any] | None = None

    @model_validator(mode="after")
    def at_least_one(self) -> "SettingsPatch":
        if (
            self.protection_enabled is None
            and self.sensitivity is None
            and self.preferences is None
        ):
            raise ValueError("at least one field is required")
        return self


class DomainIn(ApiModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
        extra="forbid",
    )

    domain: str = Field(min_length=1, max_length=253)
    list_type: ListType
    include_subdomains: bool = True

    @field_validator("domain")
    @classmethod
    def valid_domain(cls, value: str) -> str:
        normalized = normalize_domain(value)
        if normalized is None:
            raise ValueError("invalid domain")
        return normalized


class DomainOut(ApiModel):
    id: uuid.UUID
    domain: str
    list_type: ListType
    include_subdomains: bool
    created_at: datetime


class ConfigurationOut(ApiModel):
    protection_enabled: bool
    sensitivity: Sensitivity
    preferences: dict[str, Any]
    version: int
    rules: list[RuleOut]
    allowlist: list[DomainOut]
    blocklist: list[DomainOut]


class TopIndicator(ApiModel):
    code: str
    count: int


class TrendPoint(ApiModel):
    bucket: str
    analyzed: int
    allowed: int
    warned: int
    blocked: int


class DashboardOut(ApiModel):
    period: str
    since: datetime
    total_analyzed: int
    allowed: int
    warned: int
    blocked: int
    distinct_domains: int
    risk_distribution: dict[str, int]
    top_indicators: list[TopIndicator]
    recent_events: list[EventOut]
    trend: list[TrendPoint]


class HealthOut(ApiModel):
    status: str
    database: str
    databaseName: str
    version: str
