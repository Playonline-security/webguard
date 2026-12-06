import math
import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import ValidationError
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..auth import require_extension_ingest
from ..config import settings
from ..db import get_db
from ..models import Event
from ..rate_limit import rate_limit
from ..schemas import (
    EventIn,
    EventListResponse,
    EventMutationResponse,
    EventOut,
    EventSyncRequest,
    SyncItemResult,
    SyncResponse,
    SyncSummary,
)
from ..services.csv_export import events_to_csv
from ..services.events import apply_event, event_out

router = APIRouter(prefix="/api/events", tags=["events"])

SortField = Literal[
    "occurredAt", "score", "domain", "riskLevel", "action", "updatedAt"
]
SortOrder = Literal["asc", "desc"]


def _filters(
    search: str | None,
    risk_level: str | None,
    action: str | None,
    installation_id: str | None,
    date_from: datetime | None,
    date_to: datetime | None,
) -> list:
    conditions = []
    if search:
        term = f"%{search}%"
        conditions.append(
            or_(
                Event.domain.ilike(term),
                Event.reduced_url.ilike(term),
                Event.path.ilike(term),
            )
        )
    if risk_level:
        conditions.append(Event.risk_level == risk_level)
    if action:
        conditions.append(Event.action == action)
    if installation_id:
        conditions.append(Event.installation_id == installation_id)
    if date_from:
        conditions.append(Event.occurred_at >= date_from)
    if date_to:
        conditions.append(Event.occurred_at <= date_to)
    return conditions


def _sort_column(sort_by: SortField):
    return {
        "occurredAt": Event.occurred_at,
        "score": Event.score,
        "domain": Event.domain,
        "riskLevel": Event.risk_level,
        "action": Event.action,
        "updatedAt": Event.updated_at,
    }[sort_by]


@router.post(
    "",
    response_model=EventMutationResponse,
    status_code=201,
    dependencies=[
        Depends(rate_limit("events-write", 120)),
        Depends(require_extension_ingest),
    ],
)
def create_event(
    payload: EventIn,
    response: Response,
    session: Session = Depends(get_db),
) -> EventMutationResponse:
    try:
        status, event, reason = apply_event(session, payload)
    except IntegrityError:
        session.rollback()
        response.status_code = 409
        return EventMutationResponse(
            status="rejected",
            id=payload.id,
            revision=payload.revision,
            reason="id_conflict",
        )
    if status == "rejected":
        revision = event.revision if event is not None else payload.revision
        session.rollback()
        response.status_code = 409
        return EventMutationResponse(
            status="rejected",
            id=payload.id,
            revision=revision,
            reason=reason,
        )
    session.commit()
    if event is not None:
        session.refresh(event)
    response.status_code = 201 if status == "created" else 200
    return EventMutationResponse(
        status=status,
        id=payload.id,
        revision=event.revision if event is not None else payload.revision,
        event=event_out(event) if event is not None else None,
    )


@router.post(
    "/sync",
    response_model=SyncResponse,
    dependencies=[
        Depends(rate_limit("events-sync", 60)),
        Depends(require_extension_ingest),
    ],
)
def sync_events(
    payload: EventSyncRequest, session: Session = Depends(get_db)
) -> SyncResponse:
    if len(payload.events) > settings.max_sync_batch:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "batch_too_large",
                "message": f"Maximo {settings.max_sync_batch} eventos por lote",
            },
        )
    results: list[SyncItemResult] = []
    summary = SyncSummary()
    # Cada evento usa un savepoint para que un rechazo no invalide el resto
    # del lote; la transacción completa se confirma una sola vez.
    for raw in payload.events:
        try:
            item = EventIn.model_validate(raw)
        except ValidationError:
            summary.rejected += 1
            results.append(
                SyncItemResult(status="rejected", reason="validation_error")
            )
            continue
        try:
            with session.begin_nested():
                status, event, reason = apply_event(session, item)
        except IntegrityError:
            summary.rejected += 1
            results.append(
                SyncItemResult(
                    status="rejected",
                    id=item.id,
                    revision=item.revision,
                    reason="id_conflict",
                )
            )
            continue
        if status == "rejected":
            summary.rejected += 1
        else:
            setattr(summary, status, getattr(summary, status) + 1)
        results.append(
            SyncItemResult(
                status=status,
                id=item.id,
                revision=event.revision if event is not None else item.revision,
                reason=reason,
            )
        )
    session.commit()
    return SyncResponse(results=results, summary=summary)


@router.get(
    "",
    response_model=EventListResponse,
    dependencies=[Depends(rate_limit("events-read", 120))],
)
def list_events(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100, alias="pageSize"),
    search: str | None = None,
    risk_level: str | None = Query(None, alias="riskLevel"),
    action: str | None = None,
    installation_id: str | None = Query(None, alias="installationId"),
    date_from: datetime | None = Query(None, alias="dateFrom"),
    date_to: datetime | None = Query(None, alias="dateTo"),
    sort_by: SortField = Query("occurredAt", alias="sortBy"),
    sort_order: SortOrder = Query("desc", alias="sortOrder"),
    session: Session = Depends(get_db),
) -> EventListResponse:
    conditions = _filters(
        search, risk_level, action, installation_id, date_from, date_to
    )
    total = session.scalar(
        select(func.count()).select_from(Event).where(*conditions)
    ) or 0
    column = _sort_column(sort_by)
    order = column.asc() if sort_order == "asc" else column.desc()
    events = list(
        session.scalars(
            select(Event)
            .where(*conditions)
            .order_by(order)
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).all()
    )
    return EventListResponse(
        items=[event_out(event) for event in events],
        page=page,
        page_size=page_size,
        total=total,
        total_pages=math.ceil(total / page_size) if total else 0,
    )


@router.get(
    "/export",
    dependencies=[Depends(rate_limit("events-export", 5))],
)
def export_events(
    search: str | None = None,
    risk_level: str | None = Query(None, alias="riskLevel"),
    action: str | None = None,
    installation_id: str | None = Query(None, alias="installationId"),
    date_from: datetime | None = Query(None, alias="dateFrom"),
    date_to: datetime | None = Query(None, alias="dateTo"),
    session: Session = Depends(get_db),
) -> Response:
    conditions = _filters(
        search, risk_level, action, installation_id, date_from, date_to
    )
    events = session.scalars(
        select(Event)
        .where(*conditions)
        .order_by(Event.occurred_at.desc())
        .limit(settings.max_export_rows)
    ).all()
    return Response(
        content=events_to_csv(events),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="webguard-events.csv"'},
    )


@router.get(
    "/{event_id}",
    response_model=EventOut,
    dependencies=[Depends(rate_limit("events-read", 120))],
)
def get_event_detail(
    event_id: uuid.UUID, session: Session = Depends(get_db)
) -> EventOut:
    event = session.get(Event, event_id)
    if event is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "not_found", "message": "Evento no encontrado"},
        )
    return event_out(event)
