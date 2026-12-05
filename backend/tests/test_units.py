from app.config import Settings
from app.normalize import (
    domain_matches,
    origin_of,
    sanitize_path,
    validate_reduced_url,
)


def test_origin_of_normalizes_default_ports_and_ipv6():
    assert origin_of("https://cl01.test:8443/institucional") == "https://cl01.test:8443"
    assert origin_of("https://cl01.test/institucional") == "https://cl01.test"
    assert origin_of("http://[::1]:8787/") == "http://[::1]:8787"


def test_validate_reduced_url_rejects_unsafe_components():
    assert validate_reduced_url("https://cl01.test/institucional") is not None
    for value in (
        "https://cl01.test/institucional?q=1",
        "https://cl01.test/institucional#fragmento",
        "https://user:pass@cl01.test/",
        "javascript:alert(1)",
        "https://cl01.test/ruta con espacio",
    ):
        assert validate_reduced_url(value) is None


def test_sanitize_path_redacts_tokens_and_keeps_normal_segments():
    assert sanitize_path("/institucional") == "/institucional"
    assert sanitize_path("/reset/abc@example.com") == "/reset/[redactado]"
    assert sanitize_path(f"/token/{'a' * 8}.{'b' * 8}.{'c' * 8}") == "/token/[redactado]"
    assert sanitize_path(f"/token/{'x' * 32}") == "/token/[redactado]"


def test_domain_matches_respects_exact_and_subdomains():
    assert domain_matches("app.local.test", "app.local.test", False)
    assert not domain_matches("sub.app.local.test", "app.local.test", False)
    assert domain_matches("sub.app.local.test", "app.local.test", True)
    assert not domain_matches("evilapp.local.test", "app.local.test", True)


def test_settings_parse_authorized_and_cors_origins():
    settings = Settings(
        authorized_origins=" http://a.test , http://b.test ",
        cors_origins="http://c.test, http://d.test ",
    )
    assert settings.authorized_origin_list == {"http://a.test", "http://b.test"}
    assert settings.cors_origin_list == ["http://c.test", "http://d.test"]


def test_database_url_normalizes_postgres_scheme():
    from app.config import Settings

    assert Settings(database_url="postgres://u:p@h/db").database_url == (
        "postgresql+psycopg://u:p@h/db"
    )
    assert Settings(database_url="postgresql://u:p@h/db").database_url == (
        "postgresql+psycopg://u:p@h/db"
    )
    assert Settings(database_url="postgresql+psycopg://u:p@h/db").database_url == (
        "postgresql+psycopg://u:p@h/db"
    )
