from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..auth import require_dashboard_admin, require_write_token
from ..db import get_db
from ..rate_limit import rate_limit
from ..schemas import SettingsOut, SettingsPatch
from ..services.configuration import bump_version, get_settings_row, reset_defaults

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get(
    "",
    response_model=SettingsOut,
    dependencies=[Depends(rate_limit("admin-read", 120))],
)
def get_settings(session: Session = Depends(get_db)) -> SettingsOut:
    return SettingsOut.model_validate(get_settings_row(session))


@router.patch(
    "",
    response_model=SettingsOut,
    dependencies=[
        Depends(rate_limit("admin-write", 60)),
        Depends(require_write_token),
    ],
)
def patch_settings(
    payload: SettingsPatch, session: Session = Depends(get_db)
) -> SettingsOut:
    row = get_settings_row(session)
    if payload.protection_enabled is not None:
        row.protection_enabled = payload.protection_enabled
    if payload.sensitivity is not None:
        row.sensitivity = payload.sensitivity
    if payload.preferences is not None:
        row.preferences = payload.preferences
    bump_version(session)
    session.commit()
    session.refresh(row)
    return SettingsOut.model_validate(row)


@router.post(
    "/reset",
    response_model=SettingsOut,
    dependencies=[
        Depends(rate_limit("admin-write", 60)),
        Depends(require_dashboard_admin),
    ],
)
def reset_settings(session: Session = Depends(get_db)) -> SettingsOut:
    row = reset_defaults(session)
    session.commit()
    session.refresh(row)
    return SettingsOut.model_validate(row)
