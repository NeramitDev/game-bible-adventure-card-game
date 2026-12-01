#!/usr/bin/env bash
set -euo pipefail

# Daily PostgreSQL backup script for Bible Adventure (Sanctuary Core)
# Restore command (rollback):
#   pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" /path/to/backup.dump

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/bible_adventure_${TIMESTAMP}.dump"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL must be set." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"

pg_dump --format=custom --no-owner --file="$OUT_FILE" "$DATABASE_URL"
echo "Backup written: $OUT_FILE"

find "$BACKUP_DIR" -type f -name 'bible_adventure_*.dump' -mtime +"$RETENTION_DAYS" -delete
echo "Pruned backups older than ${RETENTION_DAYS} days."
