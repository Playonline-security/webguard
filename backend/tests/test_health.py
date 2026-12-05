def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "database": "ok",
        "databaseName": "webguard_test",
        "version": "0.2.0-mvp-dev",
    }
