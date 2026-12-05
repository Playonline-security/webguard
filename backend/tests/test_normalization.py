import json
from pathlib import Path

from app.normalize import normalize_domain, sanitize_path

FIXTURES = Path(__file__).resolve().parents[2] / "tests/fixtures/detection/normalization.json"


def test_domain_fixtures_match_shared_contract():
    cases = json.loads(FIXTURES.read_text())["domains"]
    for case in cases:
        assert normalize_domain(case["input"]) == case["expected"]


def test_path_fixtures_match_shared_contract():
    cases = json.loads(FIXTURES.read_text())["paths"]
    for case in cases:
        sanitized = sanitize_path(case["input"])
        assert ("[redactado]" in sanitized) is case["redacted"]


def test_invalid_domain_rejected():
    assert normalize_domain("999.1.1.1") is None
    assert normalize_domain("exa mple.com") is None
