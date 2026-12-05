import atexit
import os
import tempfile

import pgserver
from fastapi.testclient import TestClient
from sqlalchemy import text

_pg_dir = tempfile.mkdtemp(prefix="webguard-pg-")
_pg = pgserver.get_server(_pg_dir)
_pg.psql("CREATE DATABASE webguard_test")
_uri = _pg.get_uri().replace("/postgres?", "/webguard_test?")
os.environ["DATABASE_URL"] = _uri.replace(
    "postgresql://", "postgresql+psycopg://", 1
)
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["AUTHORIZED_ORIGINS"] = ",".join(
    [
        "https://example.test",
        "https://uno.example.test",
        "https://dos.example.test",
        "https://low.example.test",
        "https://medium.example.test",
        "https://high.example.test",
        "https://formula.example.test",
        "http://login.example.test",
    ]
)
atexit.register(_pg.cleanup)

from app.db import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402
from app.seed import seed_defaults  # noqa: E402

Base.metadata.create_all(engine)

import pytest  # noqa: E402


@pytest.fixture(scope="session")
def pg_server():
    return _pg


@pytest.fixture(autouse=True)
def reset_database():
    with engine.begin() as connection:
        connection.execute(
            text(
                "TRUNCATE TABLE events, rules, settings, domain_lists "
                "RESTART IDENTITY CASCADE"
            )
        )
    with SessionLocal() as session:
        seed_defaults(session)
    yield


@pytest.fixture()
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def db_session():
    with SessionLocal() as session:
        yield session
