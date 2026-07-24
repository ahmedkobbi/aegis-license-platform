#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════
# Aegis Platform — Database Restore Script
# ═══════════════════════════════════════════════════════════════════════
#
# Restores the database from a backup file.
#
# Usage:
#   ./scripts/restore.sh <backup_file>
#   ./scripts/restore.sh backups/aegis_backup_20260724_020000.db
#
# SECURITY:
#   - Requires confirmation before overwriting the live database
#   - Verifies SHA-256 hash before restoring
#   - Creates a pre-restore snapshot automatically
# ═══════════════════════════════════════════════════════════════════════

set -euo pipefail

DATABASE_URL="${DATABASE_URL:-file:/home/z/my-project/db/custom.db}"
BACKUP_FILE="${1:-}"

if [ -z "$BACKUP_FILE" ]; then
  echo "Usage: $0 <backup_file>"
  echo ""
  echo "Available backups:"
  ls -lh /home/z/my-project/backups/aegis_backup_* 2>/dev/null || echo "  No backups found"
  exit 1
fi

if [ ! -f "$BACKUP_FILE" ]; then
  echo "ERROR: Backup file not found: $BACKUP_FILE"
  exit 1
fi

# ── Verify hash ─────────────────────────────────────────────────────────
HASH_FILE="${BACKUP_FILE}.sha256"
if [ -f "$HASH_FILE" ]; then
  echo "Verifying SHA-256 hash..."
  if sha256sum -c "$HASH_FILE" --quiet; then
    echo "✓ Hash verified"
  else
    echo "ERROR: Hash verification failed — backup may be corrupted"
    exit 1
  fi
else
  echo "WARNING: No hash file found — skipping integrity check"
fi

# ── Confirmation ────────────────────────────────────────────────────────
echo ""
echo "⚠️  WARNING: This will OVERWRITE the current database!"
echo "    Database: $DATABASE_URL"
echo "    Backup:   $BACKUP_FILE"
echo ""
read -p "Type 'RESTORE' to confirm: " CONFIRM

if [ "$CONFIRM" != "RESTORE" ]; then
  echo "Restore cancelled."
  exit 0
fi

# ── Create pre-restore snapshot ─────────────────────────────────────────
echo "Creating pre-restore snapshot..."
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
if [[ "$DATABASE_URL" == file:* ]]; then
  DB_PATH="${DATABASE_URL#file:}"
  cp "$DB_PATH" "/home/z/my-project/backups/pre_restore_${TIMESTAMP}.db"
  echo "✓ Pre-restore snapshot: backups/pre_restore_${TIMESTAMP}.db"
fi

# ── Restore ─────────────────────────────────────────────────────────────
echo "Restoring..."
if [[ "$BACKUP_FILE" == *.db ]]; then
  # SQLite
  DB_PATH="${DATABASE_URL#file:}"
  cp "$BACKUP_FILE" "$DB_PATH"
  echo "✓ SQLite database restored from $BACKUP_FILE"
elif [[ "$BACKUP_FILE" == *.sql.gz ]]; then
  # PostgreSQL
  gunzip -c "$BACKUP_FILE" | psql "$DATABASE_URL"
  echo "✓ PostgreSQL database restored from $BACKUP_FILE"
fi

echo ""
echo "━━━ Restore Complete ━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "The database has been restored. Restart the application."
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
