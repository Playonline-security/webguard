import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import require_dashboard_admin
from ..db import get_db
from ..models import DomainList
from ..rate_limit import rate_limit
from ..schemas import DomainIn, DomainOut, ListType
from ..services.configuration import bump_version

router = APIRouter(prefix="/api/domains", tags=["domains"])


@router.get(
    "",
    response_model=list[DomainOut],
    dependencies=[Depends(rate_limit("admin-read", 120))],
)
def list_domains(
    list_type: ListType | None = Query(None, alias="listType"),
    search: str | None = None,
    session: Session = Depends(get_db),
) -> list[DomainOut]:
    query = select(DomainList).order_by(DomainList.created_at.desc())
    if list_type:
        query = query.where(DomainList.list_type == list_type)
    if search:
        query = query.where(DomainList.domain.ilike(f"%{search}%"))
    return [
        DomainOut.model_validate(item) for item in session.scalars(query).all()
    ]


@router.post(
    "",
    response_model=DomainOut,
    status_code=201,
    dependencies=[
        Depends(rate_limit("admin-write", 60)),
        Depends(require_dashboard_admin),
    ],
)
# Cada alta incrementa la versión de configuración para que la extensión
# vuelva a sincronizar sus listas.
def create_domain(
    payload: DomainIn, session: Session = Depends(get_db)
) -> DomainOut:
    existing = session.scalar(
        select(DomainList).where(
            DomainList.domain == payload.domain,
            DomainList.list_type == payload.list_type,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=409,
            detail={"code": "duplicate_domain", "message": "Dominio ya registrado"},
        )
    item = DomainList(
        domain=payload.domain,
        list_type=payload.list_type,
        include_subdomains=payload.include_subdomains,
    )
    session.add(item)
    bump_version(session)
    session.commit()
    session.refresh(item)
    return DomainOut.model_validate(item)


@router.delete(
    "/{domain_id}",
    status_code=204,
    dependencies=[
        Depends(rate_limit("admin-write", 60)),
        Depends(require_dashboard_admin),
    ],
)
def delete_domain(domain_id: uuid.UUID, session: Session = Depends(get_db)) -> Response:
    item = session.get(DomainList, domain_id)
    if item is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "not_found", "message": "Dominio no encontrado"},
        )
    session.delete(item)
    bump_version(session)
    session.commit()
    return Response(status_code=204)
