#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUN="$ROOT/.run"
mkdir -p "$RUN"

if [ -f "$RUN/backend.pid" ] && kill -0 "$(cat "$RUN/backend.pid")" 2>/dev/null; then
  echo "El backend ya esta en ejecucion."
  exit 0
fi

nohup "$ROOT/backend/.venv/bin/python" "$ROOT/scripts/mvp/backend.py" \
  --host 0.0.0.0 --port 8000 >"$RUN/backend.log" 2>&1 &
echo $! >"$RUN/backend.pid"

for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:8000/api/health" >/dev/null 2>&1; then
    echo "Backend listo en http://localhost:8000"
    exit 0
  fi
  sleep 1
done

echo "El backend no respondio. Revisa $RUN/backend.log"
exit 1
