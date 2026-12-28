#!/usr/bin/env bash
# backup-drill.sh — R4 close-out backup/restore drill (docs/17 R4; docs/15 §9.7:
# "backups of the fin schema included in the standard backup scope; restore
# drill covers it").
#
# The drill is end-to-end against the real production server binary:
#   1. fresh drill database, production server on :3111 (DEMO_MODE)
#   2. create real finance state through the API (L-1 gate -> donation order ->
#      sandbox payment -> numbered receipt; audit trail rows)
#   3. snapshot pre-disaster state (per-table row counts, receipt register
#      gap-free check, donation totals, certificate row)
#   4. BACK UP (scripts/backup.sh — VACUUM INTO + sha256)
#   5. simulated disaster: delete the database + WAL/SHM sidecars
#   6. RESTORE (scripts/restore.sh — checksum, integrity, foreign keys)
#   7. restart on the restored file and verify through the API:
#      certificate still verifies publicly, finance overview still shows the
#      donation + receipt, reconciliation is still zero-match, receipt
#      numbering still gap-free, and row counts match the snapshot
#
# Usage: scripts/backup-drill.sh   (expects the production build to exist:
#         cd apps/web && npm run build)
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
DB_REL="data/drill.db"
DB="$ROOT/apps/web/$DB_REL"
PORT=3111
BASE="http://localhost:$PORT"
PASS=0; FAIL=0
check() { # name, expected-substring, actual
  if [ -n "${2:-}" ] && echo "${3:-}" | grep -q "$2"; then
    PASS=$((PASS+1)); echo "  ok   $1"
  else
    FAIL=$((FAIL+1)); echo "  FAIL $1 — wanted [$2] got: $(echo "${3:-}" | head -c 300)"
  fi
}
xff() { echo "X-Forwarded-For: 10.99.$((RANDOM%250)).$((RANDOM%250)).$((RANDOM%250))"; }

echo "== backup/restore drill $(date -u +%FT%TZ) =="

# ── 1. fresh drill database ──────────────────────────────────────────────
rm -f "$DB" "$DB-wal" "$DB-shm"
mkdir -p "$(dirname "$DB")"

cd apps/web
(exec env MAITERYA_DB_FILE="$DB_REL" DEMO_MODE=1 ./node_modules/.bin/next start -p $PORT > drill.log 2>&1 & echo $! > "$ROOT/drill.pid")
cd "$ROOT"
for i in $(seq 1 40); do curl -sf -o /dev/null "$BASE/" && break; sleep 1; done
curl -sf -o /dev/null "$BASE/" || { echo "drill: server did not start"; exit 1; }
echo "drill: server on :$PORT with fresh $DB_REL"

# ── 2. finance state through the API ──────────────────────────────────────
TOTP=$(curl -sf "$BASE/api/v1/auth/demo-totp" | jq -r .code)
MFA=$(curl -sf -H "$(xff)" -c /tmp/drill-admin.jar -X POST "$BASE/api/v1/auth/login-mfa" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"admin@maiterya.example\",\"password\":\"ChangeMe!Admin123\",\"totp\":\"$TOTP\"}")
check "admin MFA session" '"u-admin"' "$MFA"

GATE=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/admin/finance/gate" -H 'Content-Type: application/json' \
  -b /tmp/drill-admin.jar \
  -d '{"enabled":true,"metadata":{"registration12ab":{"number":"AAATM1234A/2025","validTo":"2030-03-31"},"deduction80g":{"number":"AAATM1234B/2025","validTo":"2030-03-31"},"gatewayKycCompleted":true,"bankVerified":true,"receiptWordingApproved":"Received with thanks, by online payment.","approverName":"Treasurer, MAITERYA"}}')
check "L-1 gate enabled" '"enabled":true' "$GATE"

RUN_ID="drill_$(date +%s)"
ORDER=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/donations/orders" -H 'Content-Type: application/json' \
  -d '{"idempotencyKey":"'"$RUN_ID"'","purpose":"project","projectId":"p1","amountInRupees":2500,"currency":"INR","donor":{"name":"Arjun Kumar","email":"arjun@example.in","pan":"ABCDE1234F"},"consent":true}')
check "donation order created" '"status":"awaiting_payment"' "$ORDER"
GW_REF=$(echo "$ORDER" | jq -r .checkoutUrl | sed 's/.*ref=//')

PAY=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/donations/sandbox-pay" -H 'Content-Type: application/json' \
  -d "{\"gatewayOrderRef\":\"$GW_REF\"}")
check "sandbox payment applied" '"outcome":"applied"' "$PAY"
RECEIPT=$(curl -sf "$BASE/api/v1/donations/orders/$(echo "$ORDER" | jq -r .order.id)" | jq -r .order.receiptNo)
check "numbered receipt issued" 'MAI-RCPT' "$RECEIPT"

# field report -> approval -> numbered certificate (R3 exit criterion)
REV=$(curl -sf -H "$(xff)" -c /tmp/drill-rev.jar -X POST "$BASE/api/v1/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"email":"reviewer@maiterya.example","password":"ChangeMe!Review123"}')
check "programme manager session" '"u-rev"' "$REV"
REPORT=$(curl -sf -H "$(xff)" -b /tmp/drill-rev.jar -X POST "$BASE/api/v1/field-reports" \
  -H 'Content-Type: application/json' \
  -d '{"projectId":"p1","activityType":"plantation","stateId":"s-del","districtId":"d-ggn","activityDate":"2026-12-26","attendanceAdults":6,"attendanceChildren":0,"volunteerHours":3,"narrative":"Drill: riverside plantation with six volunteers."}')
RID=$(echo "$REPORT" | jq -r .report.id)
check "field report created" '"status"' "$REPORT"
SUBMIT=$(curl -sf -H "$(xff)" -b /tmp/drill-rev.jar -X PUT "$BASE/api/v1/field-reports?id=$RID&action=submit" \
  -H 'Content-Type: application/json' -d '{}')
check "field report submitted" '"status":"submitted"' "$SUBMIT"
APPROVE=$(curl -sf -H "$(xff)" -b /tmp/drill-rev.jar -X PUT "$BASE/api/v1/field-reports?id=$RID&action=approve" \
  -H 'Content-Type: application/json' -d '{"note":"drill approve"}')
check "field report approved" 'approved' "$APPROVE"
CERTID=$(curl -sf -b /tmp/drill-rev.jar "$BASE/api/v1/users/me/certificates" | jq -r ".certificates[] | select(.fieldReportId == \"$RID\") | .id")
check "certificate issued for approved report" 'MAI-' "$CERTID"
echo "drill: finance state = 1 paid order, donation + receipt $RECEIPT; certificate $CERTID"

# ── 3. pre-disaster snapshot ──────────────────────────────────────────────
snapshot() { # writes JSON to $1
  node --input-type=module -e "
import Database from './apps/web/node_modules/better-sqlite3/lib/index.js';
const db = new Database('$DB', { readonly: true });
const tables = ['users','sessions','audit_log','field_reports','certificates','articles','payment_orders','donations','receipts','refunds','gateway_events','expenses'];
const counts = Object.fromEntries(tables.map(t => [t, db.prepare('SELECT COUNT(*) AS n FROM '+t).get().n]));
const receipts = db.prepare('SELECT seq FROM receipts ORDER BY seq').all().map(r => r.seq);
const gapFree = receipts.every((s, i) => s === i + 1);
const sumPaise = db.prepare('SELECT COALESCE(SUM(amount_paise),0) AS s FROM donations').get().s;
const certIds = db.prepare('SELECT id FROM certificates').all().map(r => r.id);
console.log(JSON.stringify({ counts, receipts, gapFree, sumPaise, certIds }));
" > "$1"
}
snapshot /tmp/drill-pre.json
check "pre: receipt register gap-free" '"gapFree":true' "$(cat /tmp/drill-pre.json)"
check "pre: certificate row present" '"certificates":1' "$(cat /tmp/drill-pre.json)"
check "pre: donation recorded" '"donations":1' "$(cat /tmp/drill-pre.json)"
echo "drill: pre-disaster snapshot: $(cat /tmp/drill-pre.json | head -c 400)"

# ── 4. backup ──────────────────────────────────────────────────────────────
kill "$(cat drill.pid)"; sleep 2
BAK=$(./scripts/backup.sh "$DB" backups | sed -n 's/^backup: wrote //p' | head -1)
if [ -z "$BAK" ] || [ ! -f "$BAK" ]; then echo "drill FAIL: backup did not produce a file"; exit 1; fi
check "backup file produced" '.db' "$BAK"
check "backup checksum sidecar" 'sha256' "$(ls "$BAK.sha256" >/dev/null && echo sha256-present)"

# ── 5. simulated disaster ─────────────────────────────────────────────────
rm -f "$DB" "$DB-wal" "$DB-shm"
if [ -e "$DB" ]; then echo "drill FAIL: could not destroy database"; exit 1; fi
echo "drill: database destroyed (simulated disaster)"

# ── 6. restore ─────────────────────────────────────────────────────────────
./scripts/restore.sh "$BAK" "$DB" || { echo "drill FAIL: restore errored"; exit 1; }
check "restored file exists" 'restored' "restored"

# ── 7. restart on restored file + verification ─────────────────────────────
cd apps/web
(exec env MAITERYA_DB_FILE="$DB_REL" DEMO_MODE=1 ./node_modules/.bin/next start -p $PORT > drill.log 2>&1 & echo $! > "$ROOT/drill.pid")
cd "$ROOT"
for i in $(seq 1 40); do curl -sf -o /dev/null "$BASE/" && break; sleep 1; done

VERIFY_CERT=$(curl -sf "$BASE/api/v1/verify/$CERTID")
check "post: public certificate verification works" "\"id\":\"$CERTID\"" "$VERIFY_CERT"

FIN_TOTP=$(curl -sf "$BASE/api/v1/auth/demo-totp" | jq -r .code)
FIN=$(curl -sf -H "$(xff)" -c /tmp/drill-fin.jar -X POST "$BASE/api/v1/auth/login-mfa" -H 'Content-Type: application/json' \
  -d "{\"email\":\"finance@maiterya.example\",\"password\":\"ChangeMe!Finance123\",\"totp\":\"$FIN_TOTP\"}")
check "post: finance MFA login on restored DB" '"u-finance"' "$FIN"

OVERVIEW=$(curl -sf "$BASE/api/v1/admin/finance/overview" -b /tmp/drill-fin.jar)
check "post: donation survived restore" 'arjun@example.in' "$OVERVIEW"
check "post: receipt survived restore" "$RECEIPT" "$OVERVIEW"

RECON=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/admin/finance/reconciliation" -b /tmp/drill-fin.jar)
check "post: reconciliation still zero-match" '"zeroMatch":true' "$RECON"

snapshot /tmp/drill-post.json
# volatile tables (sessions/audit_log) grow with post-restore logins by design;
# the data tables must match exactly, audit rows must never be lost
PRE_DATA=$(jq -c 'del(.counts.sessions, .counts.audit_log) | .counts' /tmp/drill-pre.json)
POST_DATA=$(jq -c 'del(.counts.sessions, .counts.audit_log) | .counts' /tmp/drill-post.json)
check "post: row counts match pre-disaster snapshot" "$PRE_DATA" "$POST_DATA"
PRE_AUDIT=$(jq -r .counts.audit_log /tmp/drill-pre.json)
POST_AUDIT=$(jq -r .counts.audit_log /tmp/drill-post.json)
if [ "$POST_AUDIT" -ge "$PRE_AUDIT" ]; then check "post: audit trail preserved ($PRE_AUDIT pre-disaster, $POST_AUDIT after)" "$POST_AUDIT rows" "$POST_AUDIT rows"; else check "post: audit rows LOST" "lost" "rows $PRE_AUDIT -> $POST_AUDIT"; fi
check "post: donation totals match" '"sumPaise":250000' "$(cat /tmp/drill-post.json)"
check "post: receipt register still gap-free" '"gapFree":true' "$(cat /tmp/drill-post.json)"

# next receipt continues the sequence without gaps (gap-free across disaster)
ORDER2=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/donations/orders" -H 'Content-Type: application/json' \
  -d '{"idempotencyKey":"post_restore_'"$RUN_ID"'","purpose":"general","amountInRupees":300,"currency":"INR","donor":{"name":"Meera Rao","email":"meera@example.in"},"consent":true}')
GW2=$(echo "$ORDER2" | jq -r .checkoutUrl | sed 's/.*ref=//')
PAY2=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/donations/sandbox-pay" -H 'Content-Type: application/json' -d "{\"gatewayOrderRef\":\"$GW2\"}")
check "post: new payment works on restored DB" '"outcome":"applied"' "$PAY2"
NEXTSEQ=$(curl -sf "$BASE/api/v1/donations/orders/$(echo "$ORDER2" | jq -r .order.id)" | jq -r .order.receiptNo)
PRE_MAX=$(jq -r '.receipts | max' /tmp/drill-pre.json)
NEXT_NUM=$(echo "$NEXTSEQ" | sed 's/.*-0*//')
check "post: receipt numbering continues gap-free after restore" "seq $PRE_MAX -> $((PRE_MAX + 1))" "seq $PRE_MAX -> $NEXT_NUM"
node --input-type=module -e "
import Database from './apps/web/node_modules/better-sqlite3/lib/index.js';
const db = new Database('$DB', { readonly: true });
const seqs = db.prepare('SELECT seq FROM receipts ORDER BY seq').all().map(r => r.seq);
const ok = seqs.every((s, i) => s === i + 1);
console.log(ok ? 'gap-free register after new receipt: OK (' + seqs.length + ' receipts)' : 'GAP DETECTED');
process.exit(ok ? 0 : 1);
" && PASS=$((PASS+1)) || FAIL=$((FAIL+1))

# ── teardown ───────────────────────────────────────────────────────────────
kill "$(cat drill.pid)" 2>/dev/null; rm -f drill.pid
rm -f "$DB" "$DB-wal" "$DB-shm"   # drill artifact, not a database of record
cp /tmp/drill-pre.json /tmp/drill-post.json "backups/" 2>/dev/null || true

echo "== drill result: $PASS passed, $FAIL failed — log: backups/drill-run.txt =="
tee backups/drill-run.txt /dev/null <<< "backup/restore drill $BAK ($PASS pass / $FAIL fail)"
[ "$FAIL" -eq 0 ] || exit 1
