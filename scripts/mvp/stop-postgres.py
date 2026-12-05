#!/usr/bin/env python3
import json
import os
from pathlib import Path

import pgserver

PGDATA = Path.home() / ".local" / "share" / "webguard" / "postgres"


def process_alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


if PGDATA.exists():
    handles = PGDATA / ".handle_pids.json"
    if handles.exists():
        try:
            pids = json.loads(handles.read_text())
        except (OSError, ValueError):
            pids = []
        alive = [pid for pid in pids if isinstance(pid, int) and process_alive(pid)]
        handles.write_text(json.dumps(alive))
        if alive:
            print(
                f"[postgres] Procesos activos usando {PGDATA}: {alive}. No se detiene.",
                flush=True,
            )
            raise SystemExit(0)
    pgserver.get_server(PGDATA, cleanup_mode="stop").cleanup()
