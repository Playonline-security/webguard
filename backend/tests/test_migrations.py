import os
import subprocess
import sys
import uuid
from pathlib import Path

from sqlalchemy import create_engine, inspect, text

BACKEND = Path(__file__).resolve().parents[1]


def test_alembic_upgrade_creates_schema_and_seed(pg_server):
    name = f"webguard_migrate_{uuid.uuid4().hex[:8]}"
    pg_server.psql(f'CREATE DATABASE "{name}"')
    uri = (
        pg_server.get_uri()
        .replace("/postgres?", f"/{name}?")
        .replace("postgresql://", "postgresql+psycopg://", 1)
    )
    env = {**os.environ, "DATABASE_URL": uri}
    result = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=BACKEND,
        env=env,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr
    engine = create_engine(uri)
    try:
        with engine.connect() as connection:
            tables = set(inspect(connection).get_table_names())
            assert {
                "events",
                "rules",
                "settings",
                "domain_lists",
                "alembic_version",
            } <= tables
            assert connection.scalar(text("SELECT count(*) FROM rules")) == 9
            assert connection.scalar(text("SELECT count(*) FROM settings")) == 1
    finally:
        engine.dispose()
        pg_server.psql(f'DROP DATABASE "{name}"')
