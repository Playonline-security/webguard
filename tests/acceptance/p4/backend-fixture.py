import os
import subprocess
import sys
import tempfile
from pathlib import Path

import pgserver
import uvicorn

backend = Path(__file__).resolve().parents[3] / "backend"
sys.path.insert(0, str(backend))
ACCEPTANCE_DB = "webguard_acceptance"
server = pgserver.get_server(tempfile.mkdtemp(prefix="webguard-acceptance-pg-"))
try:
    server.psql(f'CREATE DATABASE "{ACCEPTANCE_DB}"')
    uri = server.get_uri().replace("/postgres?", f"/{ACCEPTANCE_DB}?")
    os.environ["DATABASE_URL"] = uri.replace(
        "postgresql://", "postgresql+psycopg://", 1
    )
    os.environ["RATE_LIMIT_ENABLED"] = "false"
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=backend,
        check=True,
    )
    from app.main import app

    print(f"[backend-fixture] database {ACCEPTANCE_DB}", flush=True)
    uvicorn.run(app, host="127.0.0.1", port=8000, log_level="warning")
finally:
    server.cleanup()
