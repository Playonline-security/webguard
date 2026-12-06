#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUN="$ROOT/.run"
mkdir -p "$RUN"

if [ -f "$RUN/lab.pid" ] || [ -f "$RUN/backend.pid" ] || [ -f "$RUN/dashboard.pid" ]; then
  echo "Ya existen procesos registrados. Ejecuta scripts/mvp/stop.sh antes de iniciar."
  exit 1
fi

if [ ! -x "$ROOT/backend/.venv/bin/python" ]; then
  echo "Falta backend/.venv. Crea el entorno con: cd backend && uv sync"
  exit 1
fi

# El laboratorio compila antes de arrancar para que la carpeta cargada
# en Chrome corresponda al código actual.
echo "[1/4] Compilando extension..."
npm run build -w @webguard/extension >/dev/null

echo "[2/4] Iniciando laboratorio..."
WEBGUARD_LAB_HOST=0.0.0.0 nohup node "$ROOT/scripts/mvp/lab.mjs" \
  >"$RUN/lab.log" 2>&1 &
echo $! >"$RUN/lab.pid"

wait_url() {
  local url="$1"
  local name="$2"
  for _ in $(seq 1 60); do
    if curl -fsS "$url" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  echo "No respondio $name ($url). Revisa $RUN/*.log"
  return 1
}

if ! wait_url "http://127.0.0.1:8787/" "laboratorio"; then
  "$ROOT/scripts/mvp/stop.sh" >/dev/null 2>&1 || true
  exit 1
fi

echo "[3/4] Iniciando backend..."
nohup "$ROOT/backend/.venv/bin/python" "$ROOT/scripts/mvp/backend.py" \
  --host 0.0.0.0 --port 8000 >"$RUN/backend.log" 2>&1 &
echo $! >"$RUN/backend.pid"

if ! wait_url "http://127.0.0.1:8000/api/health" "backend"; then
  "$ROOT/scripts/mvp/stop.sh" >/dev/null 2>&1 || true
  exit 1
fi

echo "[4/4] Iniciando dashboard..."
(
  cd "$ROOT/apps/dashboard"
  exec "$ROOT/node_modules/.bin/vite" --host 0.0.0.0 --port 5173
) >"$RUN/dashboard.log" 2>&1 &
echo $! >"$RUN/dashboard.pid"

if ! wait_url "http://127.0.0.1:5173/" "dashboard"; then
  "$ROOT/scripts/mvp/stop.sh" >/dev/null 2>&1 || true
  exit 1
fi

openssl x509 -in "$ROOT/tests/acceptance/p6/.certs/cert.pem" -pubkey -noout \
  | openssl pkey -pubin -outform der 2>/dev/null \
  | openssl dgst -sha256 -binary \
  | openssl base64 -A >"$RUN/lab-spki.txt"

WSL_IP="$(hostname -I | cut -d' ' -f1)"
WINDOWS_ROOT="$(wslpath -w "$ROOT")"

cat <<INFO

WebGuard MVP listo.

  Extension:  $ROOT/apps/extension/.output/chrome-mv3
  Windows:    $WINDOWS_ROOT\\apps\\extension\\.output\\chrome-mv3
  Dashboard:  http://localhost:5173
  API:        http://localhost:8000/api/health
  WSL IP:     $WSL_IP
  SPKI:       $(cat "$RUN/lab-spki.txt")

Chrome estable en Windows:
  powershell.exe -ExecutionPolicy Bypass -File "$WINDOWS_ROOT\\scripts\\mvp\\chrome-windows.ps1"

Detener servicios:
  scripts/mvp/stop.sh

INFO
