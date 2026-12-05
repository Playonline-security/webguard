import csv
import io
from collections.abc import Iterable
from datetime import timezone

from ..models import Event

HEADERS = [
    "id",
    "installationId",
    "domain",
    "reducedUrl",
    "path",
    "score",
    "maxPossibleScore",
    "sensitivity",
    "riskLevel",
    "indicators",
    "criticalConditions",
    "action",
    "userDecision",
    "listMatch",
    "browser",
    "occurredAt",
    "configVersion",
    "revision",
]


def neutralize(value: object) -> str:
    text = "" if value is None else str(value)
    if text.startswith(("=", "+", "-", "@", "\t", "\r")):
        return f"'{text}"
    return text


def _row(event: Event) -> list[str]:
    return [
        str(event.id),
        event.installation_id,
        event.domain,
        event.reduced_url,
        event.path,
        str(event.score),
        str(event.max_possible_score),
        event.sensitivity,
        event.risk_level,
        ";".join(item.get("code", "") for item in event.indicators),
        ";".join(item.get("code", "") for item in event.critical_conditions),
        event.action,
        event.user_decision or "",
        event.list_match,
        event.browser,
        event.occurred_at.astimezone(timezone.utc).isoformat(),
        str(event.config_version),
        str(event.revision),
    ]


def events_to_csv(events: Iterable[Event]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\r\n")
    writer.writerow(HEADERS)
    for event in events:
        writer.writerow([neutralize(value) for value in _row(event)])
    return "\ufeff" + buffer.getvalue()
