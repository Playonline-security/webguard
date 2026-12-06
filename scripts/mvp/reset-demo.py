#!/usr/bin/env python3
import argparse
import json
from datetime import datetime
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

import pgserver
from sqlalchemy import text

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
DEFAULT_PGDATA = Path.home() / ".local" / "share" / "webguard" / "postgres"
DEFAULT_DATABASE = "webguard_manual"
DEFAULT_BACKUP_DIR = ROOT / ".run" / "backups"


def safe_name(value: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_]+", value):
        raise SystemExit(f"Nombre de base invalido: {value}")
    return value


def ensure_database(server: pgserver.PostgresServer, name: str) -> None:
    exists = server.psql(
        f"SELECT 1 FROM pg_database WHERE datname = '{name}';"
    ).strip()
    if exists != "1":
        server.psql(f'CREATE DATABASE "{name}";')


def process_alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def prune_stale_handles(pgdata: Path) -> None:
    handles = pgdata / ".handle_pids.json"
    if not handles.exists():
        return
    try:
        pids = json.loads(handles.read_text())
    except (OSError, ValueError):
        pids = []
    alive = [pid for pid in pids if isinstance(pid, int) and process_alive(pid)]
    handles.write_text(json.dumps(alive))


def pg_tool(name: str) -> Path:
    return Path(pgserver.__file__).resolve().parent / "pginstall" / "bin" / name


# El respaldo se genera antes de truncar para poder recuperar la base de
# demostración si algo falla durante la recarga.
def backup_database(uri: str, database: str, backup_dir: Path) -> Path:
    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    path = backup_dir / f"{database}-{stamp}.sql"
    subprocess.run(
        [
            str(pg_tool("pg_dump")),
            "--no-owner",
            "--no-privileges",
            "-d",
            uri,
            "-f",
            str(path),
        ],
        check=True,
    )
    return path


def backend_online(port: int) -> bool:
    try:
        with urllib.request.urlopen(
            f"http://127.0.0.1:{port}/api/health", timeout=1.5
        ) as response:
            return response.status == 200
    except (urllib.error.URLError, TimeoutError, OSError):
        return False


def main() -> None:
    parser = argparse.ArgumentParser(description="Restablece datos de demostracion")
    parser.add_argument("--pgdata", default=str(DEFAULT_PGDATA))
    parser.add_argument("--database", default=DEFAULT_DATABASE)
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--backup-dir", default=str(DEFAULT_BACKUP_DIR))
    args = parser.parse_args()

    database = safe_name(args.database)
    pgdata = Path(args.pgdata).resolve()
    pgdata.parent.mkdir(parents=True, exist_ok=True)
    online = backend_online(args.port)
    if not online:
        prune_stale_handles(pgdata)

    server = pgserver.get_server(pgdata, cleanup_mode="stop")
    try:
        ensure_database(server, database)
        raw_uri = server.get_uri(database=database)
        backup = backup_database(raw_uri, database, Path(args.backup_dir))
        print(f"[reset] Respaldo previo: {backup}", flush=True)
        uri = raw_uri.replace("postgresql://", "postgresql+psycopg://", 1)
        env = os.environ.copy()
        env["DATABASE_URL"] = uri
        subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head"],
            cwd=BACKEND,
            env=env,
            check=True,
        )
        os.environ.update(env)
        sys.path.insert(0, str(BACKEND))
        from app.db import SessionLocal, engine
        from app.seed import seed_defaults

        with engine.begin() as connection:
            connection.execute(
                text(
                    "TRUNCATE TABLE events, domain_lists, rules, settings "
                    "RESTART IDENTITY CASCADE"
                )
            )
        with SessionLocal() as session:
            seed_defaults(session)
        print(
            f"[reset] Base {database} restablecida; eventos y listas vacios.",
            flush=True,
        )
    finally:
        if not online:
            server.cleanup()


if __name__ == "__main__":
    main()
