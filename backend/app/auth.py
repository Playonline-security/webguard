import secrets

from fastapi import Header, HTTPException, status

from .config import settings


def _bearer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    scheme, separator, token = authorization.partition(" ")
    if not separator or scheme.lower() != "bearer":
        return None
    return token.strip() or None


# La comparación en tiempo constante evita filtrar el token por el
# tiempo de respuesta.
def _matches(token: str | None, expected: str) -> bool:
    if not token or not expected:
        return False
    return secrets.compare_digest(token, expected)


def _unauthorized() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={
            "code": "unauthorized",
            "message": "Token de autorizacion ausente o invalido",
        },
        headers={"WWW-Authenticate": "Bearer"},
    )


def require_dashboard_admin(authorization: str | None = Header(default=None)) -> None:
    if not settings.auth_required:
        return
    if not _matches(_bearer_token(authorization), settings.dashboard_admin_token):
        raise _unauthorized()


def require_extension_ingest(authorization: str | None = Header(default=None)) -> None:
    if not settings.auth_required:
        return
    if not _matches(_bearer_token(authorization), settings.extension_ingest_token):
        raise _unauthorized()


# La escritura de configuración acepta el token de administración o el
# de ingesta de la extensión, sin conceder acceso a otras operaciones.
def require_write_token(authorization: str | None = Header(default=None)) -> None:
    if not settings.auth_required:
        return
    token = _bearer_token(authorization)
    if _matches(token, settings.dashboard_admin_token):
        return
    if _matches(token, settings.extension_ingest_token):
        return
    raise _unauthorized()
