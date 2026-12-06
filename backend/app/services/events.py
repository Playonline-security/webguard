import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Event
from ..schemas import EventIn, EventOut

# Estos campos identifican la ocurrencia original; una revisión posterior
# no puede cambiar la instalación, la fecha ni el navegador.
IMMUTABLE_FIELDS = ("installation_id", "occurred_at", "browser")
MUTABLE_FIELDS = (
    "domain",
    "reduced_url",
    "path",
    "score",
    "max_possible_score",
    "sensitivity",
    "risk_level",
    "indicators",
    "critical_conditions",
    "action",
    "user_decision",
    "list_match",
    "config_version",
    "revision",
)


def payload_values(payload: EventIn) -> dict:
    values = payload.model_dump()
    values["indicators"] = [item.model_dump() for item in payload.indicators]
    values["critical_conditions"] = [
        item.model_dump() for item in payload.critical_conditions
    ]
    return values


def event_out(event: Event) -> EventOut:
    return EventOut.model_validate(event, from_attributes=True)


def _content(event: Event) -> tuple:
    return (
        event.installation_id,
        event.domain,
        event.reduced_url,
        event.path,
        event.score,
        event.max_possible_score,
        event.sensitivity,
        event.risk_level,
        event.indicators,
        event.critical_conditions,
        event.action,
        event.user_decision,
        event.list_match,
        event.browser,
        event.occurred_at,
        event.config_version,
        event.revision,
    )


def _payload_content(payload: EventIn) -> tuple:
    return (
        payload.installation_id,
        payload.domain,
        payload.reduced_url,
        payload.path,
        payload.score,
        payload.max_possible_score,
        payload.sensitivity,
        payload.risk_level,
        [item.model_dump() for item in payload.indicators],
        [item.model_dump() for item in payload.critical_conditions],
        payload.action,
        payload.user_decision,
        payload.list_match,
        payload.browser,
        payload.occurred_at,
        payload.config_version,
        payload.revision,
    )


# El bloqueo por fila serializa revisiones concurrentes del mismo evento.
# La revisión más alta gana; si el contenido de la misma revisión difiere,
# se rechaza para no sobrescribir un resultado ya persistido.
def apply_event(
    session: Session, payload: EventIn
) -> tuple[str, Event | None, str | None]:
    existing = session.scalar(
        select(Event).where(Event.id == payload.id).with_for_update()
    )
    values = payload_values(payload)
    if existing is None:
        event = Event(**values)
        session.add(event)
        session.flush()
        return "created", event, None

    for field in IMMUTABLE_FIELDS:
        if getattr(existing, field) != getattr(payload, field):
            return "rejected", existing, "immutable_fields_changed"

    if payload.revision > existing.revision:
        for field in MUTABLE_FIELDS:
            setattr(existing, field, values[field])
        existing.updated_at = datetime.now(timezone.utc)
        session.flush()
        return "updated", existing, None

    if payload.revision < existing.revision:
        return "rejected", existing, "stale_revision"

    if _content(existing) == _payload_content(payload):
        return "duplicate", existing, None
    return "rejected", existing, "revision_conflict"


def get_event(session: Session, event_id: uuid.UUID) -> Event | None:
    return session.get(Event, event_id)
