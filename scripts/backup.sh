#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════
# Aegis Platform — Database Backup Script
# ═══════════════════════════════════════════════════════════════════════
#
# Creates a timestamped backup of the database + uploads to S3 (optional).
#
# Usage:
#   ./scripts/backup.sh                    # local backup
#   S3_BUCKET=aegis-backups ./scripts/backup.sh  # backup + upload to S3
#
# Crontab (daily at 2am):
#   0 2 * * * cd /home/z/my-project && ./scripts/backup.sh >> /var/log/aegis-backup.log 2>&1
#
# Environment:
#   DATABASE_URL  — Prisma database URL (required)
#   S3_BUCKET     — AWS S3 bucket for offsite backup (optional)
#   AWS_REGION    — AWS region (default: us-east-1)
#   RETENTION_DAYS — Delete backups older than N days (default: 30)
# ═══════════════════════════════════════════════════════════════════════

set -euo pipefail

DATABASE_URL="${DATABASE_URL:-file:/home/z/my-project/db/custom.db}"
S3_BUCKET="${S3_BUCKET:-}"
AWS_REGION="${AWS_REGION:-us-east-1}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
BACKUP_DIR="/home/z/my-project/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/aegis_backup_${TIMESTAMP}"

mkdir -p "$BACKUP_DIR"

echo "━━━ Aegis Database Backup ━━━━━━━━━━━━━━━━━━━━━"
echo "Timestamp: $(date -u '+%Y-%m-%d %H:%M:%S UTC')"
echo "Database:  $DATABASE_URL"

# ── SQLite backup ────────────────────────────────────────────────────────
if [[ "$DATABASE_URL" == file:* ]]; then
  DB_PATH="${DATABASE_URL#file:}"
  if [ ! -f "$DB_PATH" ]; then
    echo "ERROR: Database file not found: $DB_PATH"
    exit 1
  fi
  echo "Backing up SQLite: $DB_PATH"
  # Use sqlite3 .backup for consistent snapshot (or cp if sqlite3 not available)
  if command -v sqlite3 &> /dev/null; then
    sqlite3 "$DB_PATH" ".backup '$BACKUP_FILE.db'"
  else
    cp "$DB_PATH" "$BACKUP_FILE.db"
  fi
  BACKUP_FILE="${BACKUP_FILE}.db"
  echo "✓ Backup created: $BACKUP_FILE"

# ── PostgreSQL backup ────────────────────────────────────────────────────
elif [[ "$DATABASE_URL" == postgresql:* ]]; then
  echo "Backing up PostgreSQL..."
  # Extract connection params
  PG_HOST=$(echo "$DATABASE_URL" | sed -n 's/.*@\([^:]*\).*/\1/p')
  PG_PORT=$(echo "$DATABASE_URL" | sed -n 's/.*:\([0-9]*\)\/.*/\1/p')
  PG_DB=$(echo "$DATABASE_URL" | sed -n 's/.*\/\([^?]*\).*/\1/p')
  PG_USER=$(echo "$DATABASE_URL" | sed -n 's/.*:\/\/\([^:]*\).*/\1/p')

  PGPASSWORD="${DATABASE_URL#*:}" PGPASSWORD="${PGPASSWORD#*@}" PGPASSWORD="${PGPASSWORD%%/*}"
  export PGPASSWORD

  BACKUP_FILE="${BACKUP_FILE}.sql.gz"
  pg_dump --host="$PG_HOST" --port="$PG_PORT" --username="$PG_USER" --dbname="$PG_DB" --no-owner --no-privileges | gzip > "$BACKUP_FILE"
  echo "✓ Backup created: $BACKUP_FILE"
else
  echo "ERROR: Unsupported DATABASE_URL format"
  exit 1
fi

# ── Verify backup ────────────────────────────────────────────────────────
BACKUP_SIZE=$(stat -c%s "$BACKUP_FILE" 2>/dev/null || stat -f%z "$BACKUP_FILE" 2>/dev/null || echo "0")
echo "Backup size: $((BACKUP_SIZE / 1024)) KB"

if [ "$BACKUP_SIZE" -lt 1024 ]; then
  echo "WARNING: Backup is suspiciously small (<1KB) — verify database integrity"
fi

# ── Compute SHA-256 hash for integrity verification ─────────────────────
BACKUP_HASH=$(sha256sum "$BACKUP_FILE" | awk '{print $1}')
echo "SHA-256: $BACKUP_HASH"
echo "$BACKUP_HASH  $BACKUP_FILE" > "${BACKUP_FILE}.sha256"

# ── Upload to S3 (optional) ─────────────────────────────────────────────
if [ -n "$S3_BUCKET" ]; then
  echo "Uploading to S3: s3://$S3_BUCKET/$(basename "$BACKUP_FILE")"
  aws s3 cp "$BACKUP_FILE" "s3://$S3_BUCKET/$(basename "$BACKUP_FILE")" --region "$AWS_REGION"
  aws s3 cp "${BACKUP_FILE}.sha256" "s3://$S3_BUCKET/$(basename "${BACKUP_FILE}.sha256")" --region "$AWS_REGION"
  echo "✓ Uploaded to S3"

  # Delete old backups from S3
  echo "Cleaning up S3 backups older than $RETENTION_DAYS days..."
  aws s3 ls "s3://$S3_BUCKET/" --region "$AWS_REGION" | grep 'aegis_backup_' | awk '{print $4}' | while read -r old_file; do
    old_date=$(echo "$old_file" | sed -n 's/aegis_backup_\([0-9]*\)_.*/\1/p')
    if [ -n "$old_date" ]; then
      old_timestamp=$(date -d "$old_date" +%s 2>/dev/null || echo 0)
      cutoff_timestamp=$(date -d "$RETENTION_DAYS days ago" +%s 2>/dev/null || echo 0)
      if [ "$old_timestamp" -lt "$cutoff_timestamp" ]; then
        aws s3 rm "s3://$S3_BUCKET/$old_file" --region "$AWS_REGION"
        echo "  Deleted: $old_file"
      fi
    fi
  done
fi

# ── Local retention cleanup ─────────────────────────────────────────────
echo "Cleaning up local backups older than $RETENTION_DAYS days..."
find "$BACKUP_DIR" -name "aegis_backup_*" -mtime +$RETENTION_DAYS -delete
echo "✓ Cleanup complete"

echo ""
echo "━━━ Backup Complete ━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "File:  $BACKUP_FILE"
echo "Hash:  $BACKUP_HASH"
echo "Size:  $((BACKUP_SIZE / 1024)) KB"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
