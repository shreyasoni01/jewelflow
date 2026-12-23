#!/usr/bin/env bash
# JewelFlow ERP — Safe Daily MySQL 8.4 LTS Backup Script (Hostinger VPS)
# Reads DB credentials from /var/www/jewelflow/backend/.env without hardcoding secrets.
# Keeps 14 days of gzipped SQL backups in /var/backups/jewelflow.

set -euo pipefail

ENV_FILE="${ENV_FILE:-/var/www/jewelflow/backend/.env}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/jewelflow}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "[backup_mysql] ERROR: Missing env file: $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

: "${DB_HOST:=127.0.0.1}"
: "${DB_PORT:=3306}"
: "${DB_NAME:=jewelflow_prod}"
: "${DB_USER:=jewelflow_app}"

if [[ -z "${DB_PASSWORD:-}" ]]; then
  echo "[backup_mysql] ERROR: DB_PASSWORD is empty in $ENV_FILE" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/mysql_${DB_NAME}_${STAMP}.sql.gz"

# Pass password safely via temporary MySQL defaults file (never on command line / process list)
TMP_CNF="$(mktemp)"
chmod 600 "$TMP_CNF"
trap 'rm -f "$TMP_CNF"' EXIT

cat > "$TMP_CNF" <<EOF
[client]
host=${DB_HOST}
port=${DB_PORT}
user=${DB_USER}
password=${DB_PASSWORD}
EOF

mysqldump --defaults-extra-file="$TMP_CNF" \
  --single-transaction \
  --routines \
  --triggers \
  --events \
  --set-gtid-purged=OFF \
  "$DB_NAME" | gzip -9 > "$OUT_FILE"

chmod 600 "$OUT_FILE"
sha256sum "$OUT_FILE" > "${OUT_FILE}.sha256"
find "$BACKUP_DIR" -type f -name "mysql_${DB_NAME}_*.sql.gz*" -mtime "+${RETENTION_DAYS}" -delete

echo "[backup_mysql] OK: ${OUT_FILE}"
