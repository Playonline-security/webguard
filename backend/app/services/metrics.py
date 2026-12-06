from collections import Counter
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Event
from ..schemas import DashboardOut, TopIndicator, TrendPoint
from .events import event_out


def _bucket_key(moment: datetime, hourly: bool) -> str:
    moment = moment.astimezone(timezone.utc)
    if hourly:
        return moment.strftime("%Y-%m-%dT%H:00:00Z")
    return moment.strftime("%Y-%m-%d")


# Los buckets se generan completos aunque no haya eventos, para que el
# gráfico mantenga intervalos regulares.
def _buckets(since: datetime, now: datetime, hourly: bool) -> list[str]:
    keys: list[str] = []
    cursor = since.astimezone(timezone.utc)
    if hourly:
        cursor = cursor.replace(minute=0, second=0, microsecond=0)
    else:
        cursor = cursor.replace(hour=0, minute=0, second=0, microsecond=0)
    step = timedelta(hours=1) if hourly else timedelta(days=1)
    while cursor <= now:
        keys.append(_bucket_key(cursor, hourly))
        cursor += step
    return keys


def build_dashboard(session: Session, period: str, since: datetime) -> DashboardOut:
    now = datetime.now(timezone.utc)
    events = list(
        session.scalars(
            select(Event)
            .where(Event.occurred_at >= since)
            .order_by(Event.occurred_at.desc())
        ).all()
    )
    risk_distribution = {
        "none": 0,
        "low": 0,
        "medium": 0,
        "high": 0,
        "critical": 0,
    }
    actions = Counter(event.action for event in events)
    # Cada indicador activo cuenta una vez por evento; el top se calcula
    # sobre la misma ventana que el resto del dashboard.
    indicator_counts: Counter[str] = Counter()
    for event in events:
        risk_distribution[event.risk_level] = (
            risk_distribution.get(event.risk_level, 0) + 1
        )
        indicator_counts.update(
            item.get("code", "") for item in event.indicators if item.get("code")
        )

    hourly = period == "24h"
    trend_keys = _buckets(since, now, hourly)
    trend_map = {
        key: {"analyzed": 0, "allowed": 0, "warned": 0, "blocked": 0}
        for key in trend_keys
    }
    for event in events:
        key = _bucket_key(event.occurred_at, hourly)
        if key not in trend_map:
            continue
        trend_map[key]["analyzed"] += 1
        if event.action == "allow":
            trend_map[key]["allowed"] += 1
        elif event.action == "warn":
            trend_map[key]["warned"] += 1
        else:
            trend_map[key]["blocked"] += 1

    return DashboardOut(
        period=period,
        since=since,
        total_analyzed=len(events),
        allowed=actions.get("allow", 0),
        warned=actions.get("warn", 0),
        blocked=actions.get("block", 0),
        distinct_domains=len({event.domain for event in events}),
        risk_distribution=risk_distribution,
        top_indicators=[
            TopIndicator(code=code, count=count)
            for code, count in indicator_counts.most_common(5)
        ],
        recent_events=[event_out(event) for event in events[:10]],
        trend=[
            TrendPoint(bucket=key, **values) for key, values in trend_map.items()
        ],
    )
