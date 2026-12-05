import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app


def test_writes_are_rejected_without_token(client, monkeypatch):
    monkeypatch.setattr(settings, "auth_required", True)
    monkeypatch.setattr(settings, "dashboard_admin_token", "admin-token")
    monkeypatch.setattr(settings, "extension_ingest_token", "ingest-token")

    response = client.patch("/api/rules/IND01", json={"weight": 2})

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_admin_and_extension_tokens_have_distinct_scope(client, monkeypatch):
    monkeypatch.setattr(settings, "auth_required", True)
    monkeypatch.setattr(settings, "dashboard_admin_token", "admin-token")
    monkeypatch.setattr(settings, "extension_ingest_token", "ingest-token")

    denied = client.patch(
        "/api/rules/IND01",
        json={"weight": 2},
        headers={"Authorization": "Bearer ingest-token"},
    )
    assert denied.status_code == 401

    extension_write = client.post(
        "/api/events/sync",
        json={"events": []},
        headers={"Authorization": "Bearer ingest-token"},
    )
    assert extension_write.status_code == 200

    admin_write = client.patch(
        "/api/settings",
        json={"sensitivity": "high"},
        headers={"Authorization": "Bearer admin-token"},
    )
    assert admin_write.status_code == 200
    assert admin_write.json()["sensitivity"] == "high"


def test_any_write_token_can_update_settings(client, monkeypatch):
    monkeypatch.setattr(settings, "auth_required", True)
    monkeypatch.setattr(settings, "dashboard_admin_token", "admin-token")
    monkeypatch.setattr(settings, "extension_ingest_token", "ingest-token")

    extension_write = client.patch(
        "/api/settings",
        json={"sensitivity": "low"},
        headers={"Authorization": "Bearer ingest-token"},
    )
    assert extension_write.status_code == 200
    assert extension_write.json()["sensitivity"] == "low"

    admin_write = client.patch(
        "/api/settings",
        json={"sensitivity": "balanced"},
        headers={"Authorization": "Bearer admin-token"},
    )
    assert admin_write.status_code == 200
    assert admin_write.json()["sensitivity"] == "balanced"


def test_health_stays_public_when_auth_is_required(client, monkeypatch):
    monkeypatch.setattr(settings, "auth_required", True)
    monkeypatch.setattr(settings, "dashboard_admin_token", "admin-token")
    monkeypatch.setattr(settings, "extension_ingest_token", "ingest-token")

    response = client.get("/api/health")

    assert response.status_code == 200


def test_startup_rejects_missing_tokens_when_auth_is_required(monkeypatch):
    monkeypatch.setattr(settings, "auth_required", True)
    monkeypatch.setattr(settings, "dashboard_admin_token", "")
    monkeypatch.setattr(settings, "extension_ingest_token", "")

    with pytest.raises(RuntimeError, match="DASHBOARD_ADMIN_TOKEN"):
        with TestClient(app):
            pass
