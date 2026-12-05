import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from .config import settings
from .db import SessionLocal
from .routers import configuration, dashboard, domains, events, health, rules, settings as settings_router
from .seed import seed_defaults

logger = logging.getLogger("webguard")


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.auth_required:
        missing = [
            name
            for name, value in (
                ("DASHBOARD_ADMIN_TOKEN", settings.dashboard_admin_token),
                ("EXTENSION_INGEST_TOKEN", settings.extension_ingest_token),
            )
            if not value
        ]
        if missing:
            raise RuntimeError(
                "AUTH_REQUIRED=true requiere configurar: " + ", ".join(missing)
            )
    with SessionLocal() as session:
        try:
            seed_defaults(session)
        except SQLAlchemyError:
            session.rollback()
            logger.warning("No se pudieron sembrar los valores por defecto")
    yield


app = FastAPI(title=settings.app_name, version="0.2.0-mvp-dev", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept", "Authorization"],
)


@app.middleware("http")
async def limit_body_size(request: Request, call_next):
    if request.method in {"POST", "PUT", "PATCH"}:
        length = request.headers.get("content-length")
        try:
            size = int(length) if length is not None else 0
        except ValueError:
            size = 0
        if size > 1_048_576:
            return JSONResponse(
                status_code=413,
                content={
                    "error": {
                        "code": "payload_too_large",
                        "message": "El cuerpo supera 1 MiB",
                    }
                },
            )
    return await call_next(request)


@app.exception_handler(RequestValidationError)
async def validation_handler(_: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "validation_error",
                "message": "Solicitud invalida",
                "details": jsonable_encoder(exc.errors()),
            }
        },
    )


app.include_router(health.router)
app.include_router(events.router)
app.include_router(rules.router)
app.include_router(settings_router.router)
app.include_router(domains.router)
app.include_router(configuration.router)
app.include_router(dashboard.router)
