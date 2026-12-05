from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import require_dashboard_admin
from ..db import get_db
from ..models import Rule
from ..rate_limit import rate_limit
from ..schemas import RuleOut, RulePatch
from ..services.configuration import bump_version

router = APIRouter(prefix="/api/rules", tags=["rules"])


@router.get(
    "",
    response_model=list[RuleOut],
    dependencies=[Depends(rate_limit("admin-read", 120))],
)
def list_rules(session: Session = Depends(get_db)) -> list[RuleOut]:
    rules = session.scalars(select(Rule).order_by(Rule.code)).all()
    return [RuleOut.model_validate(rule) for rule in rules]


@router.patch(
    "/{code}",
    response_model=RuleOut,
    dependencies=[
        Depends(rate_limit("admin-write", 60)),
        Depends(require_dashboard_admin),
    ],
)
def patch_rule(
    code: str, payload: RulePatch, session: Session = Depends(get_db)
) -> RuleOut:
    rule = session.get(Rule, code.upper())
    if rule is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "not_found", "message": "Regla no encontrada"},
        )
    if payload.enabled is not None:
        rule.enabled = payload.enabled
    if payload.weight is not None:
        rule.weight = payload.weight
    if payload.parameters is not None:
        rule.parameters = payload.parameters
    bump_version(session)
    session.commit()
    session.refresh(rule)
    return RuleOut.model_validate(rule)
