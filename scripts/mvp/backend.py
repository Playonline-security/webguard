#!/usr/bin/env python3
import argparse
import os
import re
import subprocess
import sys
from pathlib import Path

import pgserver
import uvicorn

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
DEFAULT_PGDATA = Path.home() / ".local" / "share" / "webguard" / "postgres"
DEFAULT_DATABASE = "webguard_manual"


def safe_name(value: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_]+", value):
        raise SystemExit(f"Nombre de base invalido: {value}")
    return value


# El nombre de la base se valida antes porque se interpola en el SQL de
# creación; el resto de la conexión lo gestiona pgserver.
def ensure_database(server: pgserver.PostgresServer, name: str) -> None:
    exists = server.psql(
        f"SELECT 1 FROM pg_database WHERE datname = '{name}';"
    ).strip()
    if exists != "1":
        server.psql(f'CREATE DATABASE "{name}";')


def main() -> None:
    parser = argparse.ArgumentParser(description="Backend WebGuard con PostgreSQL local")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--pgdata", default=str(DEFAULT_PGDATA))
    parser.add_argument("--database", default=DEFAULT_DATABASE)
    parser.add_argument("--log-level", default="info")
    args = parser.parse_args()

    database = safe_name(args.database)
    pgdata = Path(args.pgdata).resolve()
    pgdata.parent.mkdir(parents=True, exist_ok=True)

    server = pgserver.get_server(pgdata, cleanup_mode="stop")
    try:
        ensure_database(server, database)
        uri = server.get_uri(database=database).replace(
            "postgresql://", "postgresql+psycopg://", 1
        )
        env = os.environ.copy()
        env["DATABASE_URL"] = uri
        # Si el entorno no define CORS, se habilita solo el dashboard local.
        env.setdefault(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173",
        )
        subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head"],
            cwd=BACKEND,
            env=env,
            check=True,
        )
        os.environ.update(env)
        sys.path.insert(0, str(BACKEND))
        from app.main import app

        print(
            f"[backend] PostgreSQL {pgdata} / {database}; API http://{args.host}:{args.port}",
            flush=True,
        )
        uvicorn.run(
            app,
            host=args.host,
            port=args.port,
            log_level=args.log_level,
        )
    finally:
        server.cleanup()


if __name__ == "__main__":
    main()
