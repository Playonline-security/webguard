import uuid

from tests.helpers import critical_payload, event_payload


def test_create_duplicate_update_stale_and_immutable(client):
    payload = event_payload()
    event_id = payload["id"]
    created = client.post("/api/events", json=payload)
    assert created.status_code == 201
    assert created.json()["status"] == "created"
    assert created.json()["revision"] == 1

    duplicate = client.post("/api/events", json=payload)
    assert duplicate.status_code == 200
    assert duplicate.json()["status"] == "duplicate"

    updated_payload = {
        **payload,
        "revision": 2,
        "score": 4,
        "riskLevel": "medium",
        "action": "warn",
        "indicators": [
            {
                "code": "IND07",
                "name": "Suplantacion de marca o intencion",
                "weight": 2,
                "reason": "Prueba",
            },
            {
                "code": "IND03",
                "name": "Caracteres o estructuras anomalas",
                "weight": 2,
                "reason": "Prueba",
            },
        ],
    }
    updated = client.post("/api/events", json=updated_payload)
    assert updated.status_code == 200
    assert updated.json()["status"] == "updated"
    assert updated.json()["revision"] == 2
    assert updated.json()["event"]["riskLevel"] == "medium"

    stale = client.post("/api/events", json=payload)
    assert stale.status_code == 409
    assert stale.json()["status"] == "rejected"
    assert stale.json()["reason"] == "stale_revision"

    immutable = client.post(
        "/api/events", json={**updated_payload, "revision": 3, "installationId": "otro"}
    )
    assert immutable.status_code == 409
    assert immutable.json()["reason"] == "immutable_fields_changed"

    detail = client.get(f"/api/events/{event_id}")
    assert detail.status_code == 200
    assert detail.json()["revision"] == 2


def test_sync_isolates_invalid_items_and_is_idempotent(client):
    first = event_payload(domain="uno.example.test", reducedUrl="https://uno.example.test/a", path="/a")
    second = event_payload(domain="dos.example.test", reducedUrl="https://dos.example.test/b", path="/b")
    invalid = event_payload(score=99)
    response = client.post(
        "/api/events/sync", json={"events": [first, second, invalid]}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["summary"] == {
        "created": 2,
        "updated": 0,
        "duplicate": 0,
        "rejected": 1,
    }
    assert body["results"][2]["reason"] == "validation_error"

    duplicate = client.post("/api/events/sync", json={"events": [first]})
    assert duplicate.json()["summary"]["duplicate"] == 1

    update = {**first, "revision": 2, "score": 3, "riskLevel": "low"}
    update["indicators"] = [
        {
            "code": "IND07",
            "name": "Suplantacion de marca o intencion",
            "weight": 2,
            "reason": "Prueba",
        },
        {
            "code": "IND01",
            "name": "Longitud excesiva de URL",
            "weight": 1,
            "reason": "Prueba",
        },
    ]
    updated = client.post("/api/events/sync", json={"events": [update]})
    assert updated.json()["summary"]["updated"] == 1


def test_list_filters_pagination_and_export(client):
    low = event_payload(
        domain="low.example.test",
        reducedUrl="https://low.example.test/a",
        path="/a",
    )
    medium = event_payload(
        domain="medium.example.test",
        reducedUrl="https://medium.example.test/b",
        path="/b",
        score=4,
        riskLevel="medium",
        action="warn",
        indicators=[
            {"code": "IND07", "name": "Marca", "weight": 2, "reason": "x"},
            {"code": "IND03", "name": "Estructura", "weight": 2, "reason": "x"},
        ],
    )
    high = event_payload(
        domain="high.example.test",
        reducedUrl="https://high.example.test/c",
        path="/c",
        score=7,
        riskLevel="high",
        action="block",
        indicators=[
            {"code": "IND08", "name": "Unicode", "weight": 3, "reason": "x"},
            {"code": "IND07", "name": "Marca", "weight": 2, "reason": "x"},
            {"code": "IND03", "name": "Estructura", "weight": 2, "reason": "x"},
        ],
    )
    for item in (low, medium, high):
        assert client.post("/api/events", json=item).status_code == 201

    filtered = client.get("/api/events", params={"riskLevel": "high"})
    assert filtered.json()["total"] == 1
    assert filtered.json()["items"][0]["domain"] == "high.example.test"

    searched = client.get("/api/events", params={"search": "medium.example"})
    assert searched.json()["total"] == 1

    paged = client.get("/api/events", params={"pageSize": 2, "sortBy": "score", "sortOrder": "asc"})
    assert paged.json()["total"] == 3
    assert paged.json()["totalPages"] == 2
    assert paged.json()["items"][0]["score"] == 2

    formula = event_payload(
        domain="formula.example.test",
        reducedUrl="https://formula.example.test/a",
        path="=cmd|' /C calc'!A0",
    )
    assert client.post("/api/events", json=formula).status_code == 201
    exported = client.get("/api/events/export")
    assert exported.status_code == 200
    assert "attachment" in exported.headers["content-disposition"]
    text = exported.content.decode("utf-8")
    assert text.startswith("\ufeff")
    assert text.startswith("\ufeffid,installationId")
    assert "'=cmd" in text


def test_event_validation_and_missing_detail(client):
    bad_domain = client.post("/api/events", json=event_payload(domain="Example.test"))
    assert bad_domain.status_code == 422
    assert bad_domain.json()["error"]["code"] == "validation_error"

    bad_url = client.post(
        "/api/events",
        json=event_payload(reducedUrl="https://example.test/a?token=secret"),
    )
    assert bad_url.status_code == 422

    bad_score = client.post("/api/events", json=event_payload(score=3))
    assert bad_score.status_code == 422

    unauthorized = client.post(
        "/api/events",
        json=event_payload(
            domain="evil.invalid",
            reducedUrl="https://evil.invalid/a",
            path="/a",
        ),
    )
    assert unauthorized.status_code == 422

    missing = client.get(f"/api/events/{uuid.uuid4()}")
    assert missing.status_code == 404


def test_critical_event_requires_consistent_action(client):
    payload = critical_payload()
    created = client.post("/api/events", json=payload)
    assert created.status_code == 201
    assert created.json()["event"]["riskLevel"] == "critical"

    inconsistent = critical_payload(action="allow", riskLevel="high")
    response = client.post("/api/events", json=inconsistent)
    assert response.status_code == 422


def test_persistence_preserves_decision_browser_and_independent_navigations(
    client, db_session
):
    from sqlalchemy import select

    from app.models import Event

    first = event_payload(
        domain="example.test",
        reducedUrl="https://example.test/login",
        path="/login",
        userDecision="allowed",
    )
    second = event_payload(
        domain="example.test",
        reducedUrl="https://example.test/cuenta",
        path="/cuenta",
        userDecision="allowed",
    )
    assert client.post("/api/events", json=first).status_code == 201
    assert client.post("/api/events", json=second).status_code == 201

    duplicate = client.post("/api/events", json=first)
    assert duplicate.status_code == 200
    assert duplicate.json()["status"] == "duplicate"

    updated = {
        **first,
        "revision": 2,
        "score": 4,
        "riskLevel": "medium",
        "action": "warn",
        "userDecision": "warned",
        "indicators": [
            {"code": "IND07", "name": "Marca", "weight": 2, "reason": "x"},
            {"code": "IND03", "name": "Estructura", "weight": 2, "reason": "x"},
        ],
    }
    response = client.post("/api/events", json=updated)
    assert response.status_code == 200
    assert response.json()["status"] == "updated"

    db_session.expire_all()
    rows = list(
        db_session.scalars(
            select(Event).where(Event.domain == "example.test").order_by(Event.path)
        ).all()
    )
    assert len(rows) == 2
    assert {row.path for row in rows} == {"/cuenta", "/login"}
    login = next(row for row in rows if row.path == "/login")
    assert login.user_decision == "warned"
    assert login.browser == "chrome"
    assert login.revision == 2
    assert all(row.browser == "chrome" for row in rows)
    assert len({row.id for row in rows}) == 2

    listed = client.get("/api/events", params={"search": "example.test"})
    assert listed.status_code == 200
    assert listed.json()["total"] == 2
