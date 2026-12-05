from typing import Any

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .models import Rule, Settings

RISKY_TLDS = ["tk", "ml", "ga", "cf", "gq", "zip", "mov", "top", "xyz", "click"]

DEFAULT_RULES: list[dict[str, Any]] = [
    {
        "code": "IND01",
        "name": "Longitud excesiva de URL",
        "description": "URL sospechosamente larga.",
        "weight": 1,
        "parameters": {"maxUrlLength": 150},
    },
    {
        "code": "IND02",
        "name": "Exceso de subdominios",
        "description": "Demasiadas etiquetas antes del dominio registrable.",
        "weight": 1,
        "parameters": {"maxSubdomains": 3},
    },
    {
        "code": "IND03",
        "name": "Caracteres o estructuras anomalas",
        "description": "Userinfo, traversal, codificacion repetida o guiones anomalos.",
        "weight": 2,
        "parameters": {},
    },
    {
        "code": "IND04",
        "name": "Host expresado como IP",
        "description": "El host es una direccion IPv4 o IPv6.",
        "weight": 2,
        "parameters": {},
    },
    {
        "code": "IND05",
        "name": "Navegacion sin HTTPS",
        "description": "La URL usa HTTP simple.",
        "weight": 1,
        "parameters": {},
    },
    {
        "code": "IND06",
        "name": "TLD de riesgo",
        "description": "El sufijo publico pertenece al catalogo configurable.",
        "weight": 1,
        "parameters": {"tldCatalog": RISKY_TLDS},
    },
    {
        "code": "IND07",
        "name": "Suplantacion de marca o intencion",
        "description": "Marca reconocida fuera de su dominio oficial o intencion sensible.",
        "weight": 2,
        "parameters": {"mode": "lexicon"},
    },
    {
        "code": "IND08",
        "name": "Suplantacion Unicode",
        "description": "Mezcla de scripts, confusables o variantes tipograficas.",
        "weight": 3,
        "parameters": {},
    },
    {
        "code": "IND09",
        "name": "Formulario sensible hacia destino no confiable",
        "description": "Credenciales enviadas a un destino estructuralmente riesgoso.",
        "weight": 3,
        "parameters": {},
    },
]

DEFAULT_SETTINGS: dict[str, Any] = {
    "id": 1,
    "protection_enabled": True,
    "sensitivity": "balanced",
    "preferences": {"theme": "system", "language": "es"},
    "version": 1,
}


def seed_defaults(session: Session) -> None:
    session.execute(
        insert(Rule).values(DEFAULT_RULES).on_conflict_do_nothing(
            index_elements=[Rule.code]
        )
    )
    session.execute(
        insert(Settings).values(DEFAULT_SETTINGS).on_conflict_do_nothing(
            index_elements=[Settings.id]
        )
    )
    session.commit()
