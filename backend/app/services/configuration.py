from datetime import datetime, timezone

from sqlalchemy.orm import Session

from ..models import Rule, Settings
from ..seed import DEFAULT_RULES, DEFAULT_SETTINGS


def get_settings_row(session: Session) -> Settings:
    row = session.get(Settings, 1)
    if row is None:
        row = Settings(**DEFAULT_SETTINGS)
        session.add(row)
        session.flush()
    return row


def bump_version(session: Session) -> Settings:
    row = get_settings_row(session)
    row.version += 1
    row.updated_at = datetime.now(timezone.utc)
    return row


# El reinicio conserva la fila de configuración y sube la versión para
# que las extensiones detecten el cambio.
def reset_defaults(session: Session) -> Settings:
    row = get_settings_row(session)
    row.protection_enabled = DEFAULT_SETTINGS["protection_enabled"]
    row.sensitivity = DEFAULT_SETTINGS["sensitivity"]
    row.preferences = dict(DEFAULT_SETTINGS["preferences"])
    row.version += 1
    row.updated_at = datetime.now(timezone.utc)
    for item in DEFAULT_RULES:
        rule = session.get(Rule, item["code"])
        if rule is None:
            rule = Rule(**item)
            session.add(rule)
        else:
            rule.name = item["name"]
            rule.description = item["description"]
            rule.enabled = True
            rule.weight = item["weight"]
            rule.parameters = dict(item["parameters"])
            rule.updated_at = datetime.now(timezone.utc)
    session.flush()
    return row
