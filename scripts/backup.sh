#!/usr/bin/env bash
# Back up PostgreSQL and the RustFS bucket to ./backups.
# Usage: ./scripts/backup.sh
# Restore steps are documented in docs/operations.md.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ ! -f .env.production ]]; then
  echo "File .env.production tidak ditemukan." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env.production
set +a

COMPOSE=(docker compose --env-file .env.production -f docker-compose.prod.yml)
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT_DIR="$ROOT_DIR/backups"
mkdir -p "$OUT_DIR/rustfs"

echo "[1/2] pg_dump -> $OUT_DIR/db-$STAMP.dump"
"${COMPOSE[@]}" exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$OUT_DIR/db-$STAMP.dump"

echo "[2/2] sinkronisasi bucket RustFS -> $OUT_DIR/rustfs/latest"
"${COMPOSE[@]}" --profile tools run --rm --no-deps backup

echo "Selesai. Salin $OUT_DIR ke lokasi offsite terenkripsi (wajib untuk disaster recovery)."
