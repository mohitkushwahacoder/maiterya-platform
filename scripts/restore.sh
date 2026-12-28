#!/usr/bin/env bash
# restore.sh — restore a SQLite backup into a target database file
# (docs/15 §9.7: the restore drill covers the fin schema).
#
# Usage: scripts/restore.sh <backupfile> <targetdb>
#   1. verifies the sha256 sidecar (silent corruption detected before use)
#   2. integrity_check + foreign_key_check on the backup itself
#   3. safety-copies the current target (pre-restore copy) if one exists
#   4. replaces the target and clears stale WAL/SHM sidecars
#   5. integrity_check on the restored file
set -euo pipefail
cd "$(dirname "$0")/.."

SRC="${1:?usage: restore.sh <backupfile> <targetdb>}"
TARGET="${2:?usage: restore.sh <backupfile> <targetdb>}"

if [ ! -f "$SRC" ]; then
  echo "restore: backup $SRC not found" >&2
  exit 1
fi

# 1. checksum verification
if [ -f "$SRC.sha256" ]; then
  if ! sha256sum -c "$SRC.sha256" --quiet; then
    echo "restore: CHECKSUM MISMATCH for $SRC — refusing to restore" >&2
    exit 1
  fi
  echo "restore: checksum verified"
else
  echo "restore: WARNING — no .sha256 sidecar for $SRC, skipping checksum gate" >&2
fi

# 2. backup integrity before anything touches the live path
node --input-type=module -e "
import Database from './apps/web/node_modules/better-sqlite3/lib/index.js';
const db = new Database('$SRC', { readonly: true });
const ic = db.prepare('PRAGMA integrity_check').get();
const icOk = Object.values(ic ?? {})[0];
if (icOk !== 'ok') { console.error('restore: backup fails integrity_check:', ic); process.exit(1); }
const fk = db.prepare('PRAGMA foreign_key_check').all();
if (fk.length) { console.error('restore: backup has foreign key violations:', fk); process.exit(1); }
console.log('restore: backup integrity + foreign keys OK');
"

# 3. safety copy of the current target
if [ -f "$TARGET" ]; then
  mkdir -p backups
  PRE="backups/pre-restore-$(date +%Y%m%d-%H%M%S).db"
  cp "$TARGET" "$PRE"
  echo "restore: current database safety-copied to $PRE"
fi

# 4. replace target, clear WAL/SHM sidecars
mkdir -p "$(dirname "$TARGET")"
rm -f "$TARGET-wal" "$TARGET-shm"
cp "$SRC" "$TARGET"
chmod 644 "$TARGET" 2>/dev/null || true

# 5. verify the restored file
node --input-type=module -e "
import Database from './apps/web/node_modules/better-sqlite3/lib/index.js';
const db = new Database('$TARGET', { readonly: true });
const ic = db.prepare('PRAGMA integrity_check').get();
const icOk = Object.values(ic ?? {})[0];
if (icOk !== 'ok') { console.error('restore: restored file fails integrity_check:', ic); process.exit(1); }
console.log('restore: $TARGET restored, integrity OK');
"

echo "restore: done — restart the application so it reopens the restored file"
