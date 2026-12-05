#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUN="$ROOT/.run"

show() {
  local file="$1"
  local name="$2"
  if [ -f "$file" ]; then
    local pid
    pid="$(cat "$file")"
    if kill -0 "$pid" 2>/dev/null; then
      echo "$name: activo (PID $pid)"
    else
      echo "$name: PID obsoleto ($pid)"
    fi
  else
    echo "$name: detenido"
  fi
}

show "$RUN/lab.pid" "Laboratorio"
show "$RUN/backend.pid" "Backend"
show "$RUN/dashboard.pid" "Dashboard"

echo -n "API: "
curl -fsS "http://127.0.0.1:8000/api/health" 2>/dev/null || echo "sin respuesta"
echo -n "Dashboard: "
if curl -fsS "http://127.0.0.1:5173/" >/dev/null 2>&1; then echo "ok"; else echo "sin respuesta"; fi
echo "WSL IP: $(hostname -I | cut -d' ' -f1)"
echo "Extension: $ROOT/apps/extension/.output/chrome-mv3"
