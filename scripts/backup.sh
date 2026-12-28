#!/usr/bin/env bash
# backup.sh — standard SQLite backup (docs/15 §9.7: finance schema included in
# the standard backup scope). Uses VACUUM INTO: an online, consistent snapshot
# that works with WAL mode and does not block readers for long.
#
# Usage: scripts/backup.sh [dbfile] [backupdir]
#   dbfile    default apps/web/data/maiterya.db
#   backupdir default backups/
# Output: backups/maiterya-YYYYmmdd-HHMMSS.db + .sha256 sidecar
set -euo pipefail
cd "$(dirname "$0")/.."

DB="${1:-apps/web/data/maiterya.db}"
DIR="${2:-backups}"
NODE_ARGS=(--input-type=module -e)

if [ ! -f "$DB" ]; then
  echo "backup: no database at $DB — nothing to back up" >&2
  exit 1
fi

mkdir -p "$DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="$DIR/maiterya-$STAMP.db"

# VACUUM INTO a timestamped snapshot (read-only source, consistent copy)
node --input-type=module -e "
import Database from './apps/web/node_modules/better-sqlite3/lib/index.js';
const src = new Database('$DB', { readonly: true });
src.exec('VACUUM INTO \'$OUT\'');
src.close();
console.log('backup: wrote $OUT');
"

# checksum sidecar (restore.sh verifies before using a backup)
sha256sum "$OUT" > "$OUT.sha256"

# finance scope confirmation (docs/15 §9.7): receipts/donations are in the file
node --input-type=module -e "
import Database from './apps/web/node_modules/better-sqlite3/lib/index.js';
const db = new Database('$OUT', { readonly: true });
const tables = ['users','articles','field_reports','certificates','evidence_files','payment_orders','donations','receipts','refunds','expenses','audit_log'];
const counts = Object.fromEntries(tables.map(t => {
  try { return [t, db.prepare('SELECT COUNT(*) AS n FROM ' + t).get().n]; }
  catch { return [t, 'n/a']; }
}));
console.log('backup rows:', JSON.stringify(counts));
const integrity = db.prepare('PRAGMA integrity_check').get();
console.log('integrity:', JSON.stringify(integrity));
"

SIZE=$(du -h "$OUT" | cut -f1)
echo "backup: $OUT ($SIZE) + sha256 sidecar"
