#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUN="$ROOT/.run"
PROFILE="${WEBGUARD_PROFILE:-$RUN/chrome-profile}"
SETTINGS="$PROFILE/Default/Local Extension Settings"
BACKUP="$RUN/backups/manual-profile-$(date +%Y%m%d-%H%M%S)"

if [ "${1:-}" != "--yes" ]; then
  echo "Cierra el Chrome del laboratorio y ejecuta: scripts/mvp/reset-manual-profile.sh --yes"
  echo "Se respaldara la configuracion/cola de la extension antes de retirarla del perfil."
  exit 2
fi

if [ ! -d "$SETTINGS" ]; then
  echo "[profile] No hay almacenamiento de extensiones en $SETTINGS"
  exit 0
fi

mkdir -p "$BACKUP"
found=0
for dir in "$SETTINGS"/*; do
  [ -d "$dir" ] || continue
  if grep -aqE 'wgEventQueue|wgConfig|WebGuard|webguard' "$dir"/* 2>/dev/null; then
    cp -a "$dir" "$BACKUP/"
    rm -rf "$dir"
    echo "[profile] Retirado $(basename "$dir"); respaldo en $BACKUP"
    found=1
  fi
done

if [ "$found" -eq 0 ]; then
  echo "[profile] No se encontro almacenamiento de WebGuard; nada que limpiar."
else
  echo "[profile] Cola/configuración de WebGuard reiniciada. Vuelve a abrir el popup para regenerar wgConfig."
fi
