from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..db import get_db
from ..rate_limit import rate_limit
from ..schemas import DashboardOut
from ..services.metrics import build_dashboard

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])

Period = Literal["24h", "7d", "30d"]
PERIOD_DELTA = {"24h": timedelta(hours=24), "7d": timedelta(days=7), "30d": timedelta(days=30)}


@router.get(
    "",
    response_model=DashboardOut,
    dependencies=[Depends(rate_limit("dashboard-read", 120))],
)
def get_dashboard(
    period: Period = Query("7d"),
    session: Session = Depends(get_db),
) -> DashboardOut:
    since = datetime.now(timezone.utc) - PERIOD_DELTA[period]
    return build_dashboard(session, period, since)
