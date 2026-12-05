from sqlalchemy import func, select

from app.models import Rule, Settings
from app.seed import seed_defaults


def test_rules_settings_and_reset(client):
    rules = client.get("/api/rules")
    assert rules.status_code == 200
    assert len(rules.json()) == 9

    patched = client.patch("/api/rules/IND01", json={"weight": 2})
    assert patched.status_code == 200
    assert patched.json()["weight"] == 2

    settings = client.get("/api/settings")
    assert settings.json()["version"] == 2

    updated = client.patch("/api/settings", json={"sensitivity": "high"})
    assert updated.status_code == 200
    assert updated.json()["sensitivity"] == "high"
    assert updated.json()["version"] == 3

    reset = client.post("/api/settings/reset")
    assert reset.status_code == 200
    assert reset.json()["sensitivity"] == "balanced"
    assert reset.json()["version"] == 4

    rule = client.get("/api/rules").json()
    assert next(item for item in rule if item["code"] == "IND01")["weight"] == 1

    assert client.patch("/api/rules/IND01", json={"weight": 5}).status_code == 422
    assert client.patch("/api/rules/IND99", json={"weight": 2}).status_code == 404
    assert client.patch("/api/settings", json={}).status_code == 422


def test_domain_crud_and_configuration(client):
    created = client.post(
        "/api/domains",
        json={"domain": "Example.COM", "listType": "allowlist"},
    )
    assert created.status_code == 201
    body = created.json()
    assert body["domain"] == "example.com"
    domain_id = body["id"]

    duplicate = client.post(
        "/api/domains",
        json={"domain": "example.com", "listType": "allowlist"},
    )
    assert duplicate.status_code == 409

    listed = client.get("/api/domains", params={"listType": "allowlist"})
    assert len(listed.json()) == 1

    configuration = client.get("/api/configuration")
    assert configuration.status_code == 200
    assert len(configuration.json()["allowlist"]) == 1
    assert configuration.json()["blocklist"] == []

    deleted = client.delete(f"/api/domains/{domain_id}")
    assert deleted.status_code == 204
    assert client.get("/api/domains").json() == []


def test_seed_is_idempotent(db_session):
    seed_defaults(db_session)
    seed_defaults(db_session)
    assert db_session.scalar(select(func.count()).select_from(Rule)) == 9
    assert db_session.scalar(select(func.count()).select_from(Settings)) == 1
