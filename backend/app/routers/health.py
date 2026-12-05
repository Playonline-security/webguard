from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from ..db import get_db
from ..schemas import HealthOut

router = APIRouter(prefix="/api/health", tags=["health"])


@router.get("", response_model=HealthOut)
def health(session: Session = Depends(get_db)) -> HealthOut:
    try:
        database_name = session.scalar(text("SELECT current_database()"))
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=503,
            detail={"code": "database_unavailable", "message": "Base de datos no disponible"},
        ) from exc
    return HealthOut(
        status="ok",
        database="ok",
        databaseName=str(database_name),
        version="0.2.0-mvp-dev",
    )
