import ipaddress
import re
import unicodedata
from urllib.parse import SplitResult, unquote, urlsplit

import idna

# Los valores opacos se detectan antes de persistir la ruta; la lista de
# patrones es deliberadamente conservadora para no redactar rutas normales.
MAX_PATH = 1024
REDACTED = "[redactado]"
SENSITIVE_KEY = re.compile(
    r"(token|session|auth|key|secret|password|pwd|reset|invite|code)", re.IGNORECASE
)
JWT = re.compile(r"^[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}$")
EMAIL = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
UUID = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.IGNORECASE,
)
LONG_TOKEN = re.compile(r"^[A-Za-z0-9_.-]{24,}$")
CARD_LIKE = re.compile(r"^\d{13,19}$")
KEY_VALUE = re.compile(r"^[A-Za-z0-9_.-]+=[^&]+$")


def has_control_or_space(value: str) -> bool:
    return any(char.isspace() or ord(char) < 0x20 for char in value)


def _parse_host(value: str) -> str | None:
    try:
        split = urlsplit(value if "://" in value else f"//{value}")
    except ValueError:
        return None
    return split.hostname


def _normalize_label(label: str) -> str | None:
    if not label:
        return None
    if label.startswith("_") and label.isascii():
        return label.lower()
    normalized = unicodedata.normalize("NFKC", label).lower()
    try:
        return idna.encode(normalized, uts46=True, std3_rules=True).decode("ascii")
    except (idna.IDNAError, UnicodeError):
        if normalized.isascii() and len(normalized) <= 63:
            return normalized
        return None


# Se exige una forma ASCII estable para comparar dominios y para que la
# unicidad de la lista de dominios no dependa de la representación Unicode.
def normalize_domain(input_value: str) -> str | None:
    value = input_value.strip()
    if not value:
        return None
    host = _parse_host(value)
    if host is None:
        return None
    host = host.strip().lower().rstrip(".")
    if not host or has_control_or_space(host):
        return None
    if host.startswith("[") and host.endswith("]"):
        host = host[1:-1]
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        address = None
    if address is not None:
        return address.compressed
    labels = host.split(".")
    if any(not label for label in labels):
        return None
    if all(label.isdigit() for label in labels):
        return None
    normalized_labels = []
    for label in labels:
        normalized = _normalize_label(label)
        if normalized is None:
            return None
        normalized_labels.append(normalized)
    normalized_host = ".".join(normalized_labels)
    if len(normalized_host) > 253:
        return None
    return normalized_host


# La URL reducida no puede contener credenciales, query ni fragmento:
# esos datos no forman parte de la evidencia que necesita el dashboard.
def validate_reduced_url(value: str) -> SplitResult | None:
    if not value or has_control_or_space(value):
        return None
    try:
        split = urlsplit(value)
        _ = split.port
    except ValueError:
        return None
    if split.scheme not in ("http", "https"):
        return None
    if not split.hostname or split.username or split.password:
        return None
    if split.query or split.fragment:
        return None
    return split


def origin_of(value: str) -> str | None:
    split = validate_reduced_url(value)
    if split is None:
        return None
    host = split.hostname or ""
    if ":" in host and not host.startswith("["):
        host = f"[{host}]"
    port = f":{split.port}" if split.port is not None else ""
    return f"{split.scheme}://{host}{port}"


def sanitize_path(pathname: str) -> str:
    segments = []
    for segment in pathname.split("/"):
        if not segment:
            segments.append(segment)
            continue
        decoded = unquote(segment)
        redact = (
            bool(JWT.match(decoded))
            or bool(EMAIL.match(decoded))
            or bool(UUID.match(decoded))
            or bool(CARD_LIKE.match(decoded))
            or bool(LONG_TOKEN.match(decoded))
            or (
                bool(KEY_VALUE.match(decoded))
                and bool(SENSITIVE_KEY.search(decoded.split("=", 1)[0]))
            )
            or len(decoded) > 128
        )
        segments.append(REDACTED if redact else segment)
    return "/".join(segments)[:MAX_PATH]


def domain_matches(hostname: str, entry: str, include_subdomains: bool) -> bool:
    host = hostname.lower().rstrip(".")
    base = normalize_domain(entry)
    if not base:
        return False
    if host == base:
        return True
    return include_subdomains and host.endswith(f".{base}")
