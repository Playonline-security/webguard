import uuid
from datetime import datetime, timezone
from typing import Any


def event_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "id": str(uuid.uuid4()),
        "installationId": "inst-test",
        "domain": "example.test",
        "reducedUrl": "https://example.test/login",
        "path": "/login",
        "score": 2,
        "maxPossibleScore": 16,
        "sensitivity": "balanced",
        "riskLevel": "low",
        "indicators": [
            {
                "code": "IND07",
                "name": "Suplantacion de marca o intencion",
                "weight": 2,
                "reason": "Prueba",
            }
        ],
        "criticalConditions": [],
        "action": "allow",
        "listMatch": "none",
        "browser": "chrome",
        "occurredAt": datetime.now(timezone.utc).isoformat(),
        "configVersion": 1,
        "revision": 1,
    }
    payload.update(overrides)
    return payload


def critical_payload(**overrides: Any) -> dict[str, Any]:
    payload = event_payload(
        domain="login.example.test",
        reducedUrl="http://login.example.test/collect",
        path="/collect",
        score=4,
        riskLevel="critical",
        action="block",
        indicators=[
            {
                "code": "IND05",
                "name": "Navegacion sin HTTPS",
                "weight": 1,
                "reason": "HTTP simple",
            },
            {
                "code": "IND09",
                "name": "Formulario sensible",
                "weight": 3,
                "reason": "Credenciales a destino riesgoso",
            },
        ],
        criticalConditions=[
            {
                "code": "CC03",
                "name": "Credenciales por HTTP",
                "reason": "Envio de credenciales sin cifrar",
            }
        ],
    )
    payload.update(overrides)
    return payload
