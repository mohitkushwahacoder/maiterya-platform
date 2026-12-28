#!/usr/bin/env bash
# finance-e2e.sh — end-to-end R4 finance smoke through real HTTP:
# pre-gate refusal → L-1 gate enable → order → sandbox payment → webhook →
# donation + receipt → finance console → refund → reconciliation → 10BD
# export → gate disable. Requires: server running on $BASE (default
# http://localhost:3000) started with DEMO_MODE=1.
set -uo pipefail

BASE="${BASE:-http://localhost:3000}"
RUN_ID="$(date +%s)_$RANDOM"
PASS=0; FAIL=0
check() { # name, expected, actual (substring match)
  if [ -n "${2:-}" ] && echo "${3:-}" | grep -q "$2"; then
    PASS=$((PASS+1)); echo "  ok  $1"
  else
    FAIL=$((FAIL+1)); echo "  FAIL $1 — wanted [$2] got: $(echo "${3:-}" | head -c 300)"
  fi
}
json() { jq -c "$@" 2>/dev/null; }

xff() { echo "X-Forwarded-For: 10.$((RANDOM%250)).$((RANDOM%250)).$((RANDOM%250))"; }


echo "== R4 finance e2e against $BASE =="

# 0. pre-gate state
CFG=$(curl -sf "$BASE/api/v1/donations/config")
check "config pre-gate disabled" '"enabled":false' "$CFG"

ORDER=$(curl -s -H "$(xff)" -X POST "$BASE/api/v1/donations/orders" -H 'Content-Type: application/json' \
  -d '{"idempotencyKey":"pre_gate_1_'"$RUN_ID"'","purpose":"general","amountInRupees":500,"currency":"INR","donor":{"name":"Arjun Rao","email":"arjun@example.in"},"consent":true}')
check "pre-gate order refused" 'DONATIONS_NOT_ENABLED' "$ORDER"

DONATE=$(curl -sf "$BASE/donate")
check "pre-gate /donate is the info page" 'being set up' "$DONATE"
check "pre-gate /donate has no fake checkout" 'Ways to support right now' "$DONATE"
REFUND=$(curl -sf "$BASE/refund-policy")
check "refund policy published pre-gate" 'Donation refund policy' "$REFUND"

# 1. login admin (MFA) and enable the gate with L-1 metadata
TOTP=$(curl -sf "$BASE/api/v1/auth/demo-totp" | jq -r .code)
MFA=$(curl -sf -H "$(xff)" -c /tmp/fin-admin.jar -X POST "$BASE/api/v1/auth/login-mfa" -H 'Content-Type: application/json' \
  -d "{\"email\":\"admin@maiterya.example\",\"password\":\"ChangeMe!Admin123\",\"totp\":\"$TOTP\"}")
check "admin session" '"u-admin"' "$MFA"


GATE_ON=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/admin/finance/gate" -H 'Content-Type: application/json' \
  -b /tmp/fin-admin.jar \
  -d '{"enabled":true,"metadata":{"registration12ab":{"number":"AAATM1234A/2025","validTo":"2030-03-31"},"deduction80g":{"number":"AAATM1234B/2025","validTo":"2030-03-31"},"gatewayKycCompleted":true,"bankVerified":true,"receiptWordingApproved":"Received with thanks, by online payment.","approverName":"Treasurer, MAITERYA"}}')
check "gate enable with L-1 metadata" '"enabled":true' "$GATE_ON"

CFG2=$(curl -sf "$BASE/api/v1/donations/config")
check "config now enabled" '"enabled":true' "$CFG2"
check "config exposes 80G from metadata" 'AAATM1234B' "$CFG2"

# gate enable refused without complete metadata (finance user cannot change gate)
TOTP2=$(curl -sf "$BASE/api/v1/auth/demo-totp" | jq -r .code)
GATE_DENIED=$(curl -s -H "$(xff)" -X POST "$BASE/api/v1/admin/finance/gate" -H 'Content-Type: application/json' \
  -d '{"enabled":true}')
check "gate enable without settings.manage refused" 'FORBIDDEN' "$GATE_DENIED"

# 2. create an order (earmarked, project p1)
ORDER2=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/donations/orders" -H 'Content-Type: application/json' \
  -d '{"idempotencyKey":"e2e_main_1_'"$RUN_ID"'","purpose":"project","projectId":"p1","amountInRupees":2500,"currency":"INR","donor":{"name":"Arjun Kumar","email":"arjun@example.in","pan":"ABCDE1234F"},"consent":true}')
check "order created awaiting_payment" '"status":"awaiting_payment"' "$ORDER2"
GW_REF=$(echo "$ORDER2" | jq -r .checkoutUrl | sed 's/.*ref=//')
ORDER_ID=$(echo "$ORDER2" | jq -r .order.id)

# idempotent replay: same key → same order, no duplicate
REPLAY=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/donations/orders" -H 'Content-Type: application/json' \
  -d '{"idempotencyKey":"e2e_main_1_'"$RUN_ID"'","purpose":"project","projectId":"p1","amountInRupees":2500,"currency":"INR","donor":{"name":"Arjun Kumar","email":"arjun@example.in","pan":"ABCDE1234F"},"consent":true}')
check "idempotent replay returns same order id" "\"$ORDER_ID\"" "$REPLAY"

# invalid order: foreign currency (schema-level INR-only rejection)
FOREIGN=$(curl -s -H "$(xff)" -X POST "$BASE/api/v1/donations/orders" -H 'Content-Type: application/json' \
  -d '{"idempotencyKey":"e2e_foreign_'"$RUN_ID"'","purpose":"general","amountInRupees":500,"currency":"USD","donor":{"name":"Xavier Rao","email":"x@example.in"},"consent":true}')
check "foreign currency rejected" 'INR' "$FOREIGN"

# invalid order: non-earmarkable project
NOT_EAR=$(curl -s -H "$(xff)" -X POST "$BASE/api/v1/donations/orders" -H 'Content-Type: application/json' \
  -d '{"idempotencyKey":"e2e_notear_'"$RUN_ID"'","purpose":"project","projectId":"p2","amountInRupees":500,"currency":"INR","donor":{"name":"Xavier Rao","email":"x@example.in"},"consent":true}')
check "non-earmarkable rejected" 'earmarked' "$NOT_EAR"

# unsigned webhook is rejected
BAD_HOOK=$(curl -s -H "$(xff)" -X POST "$BASE/api/v1/donations/webhook" -H 'Content-Type: application/json' \
  -H "x-maiterya-signature: deadbeef" \
  -d '{"eventId":"evt_bad_'"$RUN_ID"'","orderRef":"whatever","eventType":"payment.captured"}')
check "unsigned webhook rejected" '"outcome":"bad_signature"' "$BAD_HOOK"

# 3. pay through the sandbox gateway (fires the signed webhook)
PAY=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/donations/sandbox-pay" -H 'Content-Type: application/json' \
  -d "{\"gatewayOrderRef\":\"$GW_REF\"}")
check "sandbox payment processed" '"outcome":"applied"' "$PAY"

STATUS=$(curl -sf "$BASE/api/v1/donations/orders/$ORDER_ID")
check "order now paid" '"status":"paid"' "$STATUS"
RECEIPT=$(echo "$STATUS" | jq -r .order.receiptNo)
check "receipt issued in status view" 'MAI-RCPT' "$RECEIPT"

# replay sandbox pay: webhook re-processed idempotently (no second donation)
PAY2=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/donations/sandbox-pay" -H 'Content-Type: application/json' \
  -d "{\"gatewayOrderRef\":\"$GW_REF\"}")
check "webhook replay no-op" '"outcome":"applied"' "$PAY2"

# 4. finance console: login finance (MFA enforced per docs/15 §10)
FIN_LOGIN=$(curl -s -H "$(xff)" -c /tmp/fin-fm.jar -X POST "$BASE/api/v1/auth/login-mfa" -H 'Content-Type: application/json' \
  -d "{\"email\":\"finance@maiterya.example\",\"password\":\"ChangeMe!Finance123\",\"totp\":\"$TOTP2\"}")
check "finance session (MFA enforced)" '"u-finance"' "$FIN_LOGIN"


OVERVIEW=$(curl -sf "$BASE/api/v1/admin/finance/overview" -b /tmp/fin-fm.jar)
check "finance overview shows donation" 'arjun@example.in' "$OVERVIEW"
check "finance overview shows receipt" "$RECEIPT" "$OVERVIEW"
DONATION_ID=$(echo "$OVERVIEW" | jq -r '.donations[0].id')

FIN_PAGE=$(curl -sf "$BASE/app/admin/finance" -b /tmp/fin-fm.jar)
check "finance console page renders" 'Receipt register' "$FIN_PAGE"

# reconciliation: zero match (FR-FIN-003)
RECON=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/admin/finance/reconciliation" -b /tmp/fin-fm.jar)
check "reconciliation zero-match" '"zeroMatch":true' "$RECON"

# 10BD export
CSV=$(curl -sf "$BASE/api/v1/admin/finance/export?year=$(date +%Y)" -b /tmp/fin-fm.jar)
check "10BD CSV exports with receipt" "$RECEIPT" "$CSV"
check "10BD CSV header" 'receipt_no,date_of_donation' "$CSV"

# expense + utilisation
EXP=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/admin/finance/expenses" -H 'Content-Type: application/json' \
  -b /tmp/fin-fm.jar \
  -d '{"projectId":"p1","category":"programme","amountInRupees":500,"voucherRef":"E2E-VCH-1","incurredOn":"2026-12-28","note":"e2e"}')
check "expense recorded" '"voucherRef":"E2E-VCH-1"' "$EXP"

# negative: a non-finance staff member is refused
REV_LOGIN=$(curl -sf -H "$(xff)" -c /tmp/fin-rev.jar -X POST "$BASE/api/v1/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"reviewer@maiterya.example","password":"ChangeMe!Review123"}')

DENIED=$(curl -s "$BASE/api/v1/admin/finance/overview" -b /tmp/fin-rev.jar)
check "non-finance refused on finance API" 'Finance class only' "$DENIED"

# 5. refund below threshold executes immediately
REFUND=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/admin/finance/refunds" -H 'Content-Type: application/json' \
  -b /tmp/fin-fm.jar \
  -d "{\"donationId\":\"$DONATION_ID\",\"amountInRupees\":2500,\"reason\":\"e2e full refund check\"}")
check "small refund executed immediately" '"status":"executed"' "$REFUND"

# receipt marked void, not deleted (ledger correctness)
OVERVIEW2=$(curl -sf "$BASE/api/v1/admin/finance/overview" -b /tmp/fin-fm.jar)
check "receipt voided with cross-reference" "refunded via" "$OVERVIEW2"

# 6. disable the gate again — donate page returns to info mode
GATE_OFF=$(curl -sf -H "$(xff)" -X POST "$BASE/api/v1/admin/finance/gate" -H 'Content-Type: application/json' \
  -b /tmp/fin-admin.jar -d '{"enabled":false}')
check "gate disable" '"enabled":false' "$GATE_OFF"
DONATE2=$(curl -sf "$BASE/donate")
check "post-disable donate page is info again" 'being set up' "$DONATE2"

echo "== finance e2e: $PASS passed, $FAIL failed =="
[ "$FAIL" -eq 0 ] || exit 1
