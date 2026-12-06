from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


DEFAULT_AUTHORIZED_ORIGINS = ",".join(
    [
        "http://192.168.1.50:8787",
        "http://192.168.1.51:8787",
        "http://app.local.test:8787",
        "http://critical.test:8787",
        "http://dnr-blocked.test:8787",
        "http://dom-block.test:8787",
        "http://legit.test:8787",
        "http://login.example.test:8787",
        "http://paypal-secure---verify.example.tk:8787",
        "http://paypal-secure-verify.example.tk:8787",
        "http://secure---login.paypal.verify.account.example.tk:8787",
        "http://secure---login.paypal.verify.account.paypal-secure.example.tk:8787",
        "http://secure-paypal-verify.example.tk:8787",
        "http://url-block.test:8787",
        "http://warn.test:8787",
        "https://cl01.test:8443",
        "https://cl03.test:8443",
        "https://cl04.test:8443",
        "https://cl08-start.test:8443",
        "https://cl08a.test:8443",
        "https://cl08b.test:8443",
        "https://cl09.test:8443",
        "https://cl10.test:8443",
        "https://paypal-secure-verification.example.tk:8443",
        "https://secure-paypal-verify.example.test:8443",
        "https://www.portal.universidad.edu.test:8443",
        "https://xn--mnchen-3ya.test:8443",
        "https://xn--pypal-4ve.test:8443",
    ]
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "WebGuard API"
    env: str = "development"
    database_url: str = "postgresql+psycopg://webguard:webguard@localhost:5432/webguard"
    cors_origins: str = "http://localhost:5173"
    authorized_origins: str = DEFAULT_AUTHORIZED_ORIGINS
    auth_required: bool = False
    dashboard_admin_token: str = ""
    extension_ingest_token: str = ""
    rate_limit_enabled: bool = True
    max_sync_batch: int = Field(default=50, ge=1, le=100)
    max_export_rows: int = Field(default=50000, ge=1, le=100000)

    # Render entrega la URL con el esquema antiguo; se normaliza para que
    # SQLAlchemy use el driver psycopg.
    @field_validator("database_url")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        if value.startswith("postgres://"):
            return "postgresql+psycopg://" + value.removeprefix("postgres://")
        if value.startswith("postgresql://"):
            return "postgresql+psycopg://" + value.removeprefix("postgresql://")
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]

    # La lista blanca de orígenes se aplica al validar eventos entrantes.
    @property
    def authorized_origin_list(self) -> set[str]:
        return {
            item.strip()
            for item in self.authorized_origins.split(",")
            if item.strip()
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
