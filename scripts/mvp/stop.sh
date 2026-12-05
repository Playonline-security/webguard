#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUN="$ROOT/.run"
COMPONENT="${1:-all}"

stop_pid_file() {
  local file="$1"
  local name="$2"
  if [ ! -f "$file" ]; then
    return 0
  fi
  local pid
  pid="$(cat "$file" 2>/dev/null || true)"
  if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
    echo "Deteniendo $name (PID $pid)..."
    kill -TERM "$pid" 2>/dev/null || true
    for _ in $(seq 1 20); do
      if ! kill -0 "$pid" 2>/dev/null; then
        break
      fi
      sleep 0.5
    done
    if kill -0 "$pid" 2>/dev/null; then
      kill -KILL "$pid" 2>/dev/null || true
    fi
  fi
  rm -f "$file"
}

case "$COMPONENT" in
  all)
    stop_pid_file "$RUN/dashboard.pid" "dashboard"
    stop_pid_file "$RUN/lab.pid" "laboratorio"
    stop_pid_file "$RUN/backend.pid" "backend"
    "$ROOT/backend/.venv/bin/python" "$ROOT/scripts/mvp/stop-postgres.py" >/dev/null 2>&1 || true
    ;;
  backend)
    stop_pid_file "$RUN/backend.pid" "backend"
    "$ROOT/backend/.venv/bin/python" "$ROOT/scripts/mvp/stop-postgres.py" >/dev/null 2>&1 || true
    ;;
  dashboard)
    stop_pid_file "$RUN/dashboard.pid" "dashboard"
    ;;
  lab)
    stop_pid_file "$RUN/lab.pid" "laboratorio"
    ;;
  *)
    echo "Uso: scripts/mvp/stop.sh [all|backend|dashboard|lab]"
    exit 1
    ;;
esac
