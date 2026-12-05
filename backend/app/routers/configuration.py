from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import DomainList, Rule
from ..rate_limit import rate_limit
from ..schemas import ConfigurationOut, DomainOut, RuleOut
from ..services.configuration import get_settings_row

router = APIRouter(prefix="/api/configuration", tags=["configuration"])


@router.get(
    "",
    response_model=ConfigurationOut,
    dependencies=[Depends(rate_limit("admin-read", 120))],
)
def get_configuration(session: Session = Depends(get_db)) -> ConfigurationOut:
    settings = get_settings_row(session)
    rules = session.scalars(select(Rule).order_by(Rule.code)).all()
    domains = session.scalars(
        select(DomainList).order_by(DomainList.created_at.desc())
    ).all()
    return ConfigurationOut(
        protection_enabled=settings.protection_enabled,
        sensitivity=settings.sensitivity,
        preferences=settings.preferences,
        version=settings.version,
        rules=[RuleOut.model_validate(rule) for rule in rules],
        allowlist=[
            DomainOut.model_validate(item)
            for item in domains
            if item.list_type == "allowlist"
        ],
        blocklist=[
            DomainOut.model_validate(item)
            for item in domains
            if item.list_type == "blocklist"
        ],
    )
