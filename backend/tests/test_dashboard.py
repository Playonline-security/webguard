from datetime import datetime, timezone

from tests.helpers import event_payload


def test_dashboard_aggregates_real_events(client):
    now = datetime.now(timezone.utc).isoformat()
    low = event_payload(
        domain="low.example.test",
        reducedUrl="https://low.example.test/a",
        path="/a",
        occurredAt=now,
    )
    medium = event_payload(
        domain="medium.example.test",
        reducedUrl="https://medium.example.test/b",
        path="/b",
        occurredAt=now,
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
        occurredAt=now,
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

    response = client.get("/api/dashboard", params={"period": "7d"})
    assert response.status_code == 200
    body = response.json()
    assert body["totalAnalyzed"] == 3
    assert body["allowed"] == 1
    assert body["warned"] == 1
    assert body["blocked"] == 1
    assert body["distinctDomains"] == 3
    assert body["riskDistribution"] == {
        "none": 0,
        "low": 1,
        "medium": 1,
        "high": 1,
        "critical": 0,
    }
    assert body["topIndicators"][0] == {"code": "IND07", "count": 3}
    assert len(body["recentEvents"]) == 3
    assert len(body["trend"]) >= 7
    assert sum(point["analyzed"] for point in body["trend"]) == 3
