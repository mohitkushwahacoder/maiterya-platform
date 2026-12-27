#!/bin/sh
# End-to-end certificate flow on the production build:
# login as reviewer (programme_manager) → create field report → submit →
# approve → certificate issued in the response → public verification page.
set -e
cd /home/z/my-project/apps/web
BASE=http://localhost:3000

echo "== login as reviewer =="
curl -s -c /tmp/jar.txt -X POST $BASE/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"reviewer@maiterya.example","password":"ChangeMe!Review123"}' | head -c 120
echo ""

echo "== create + submit + approve a field report =="
REPORT=$(curl -s -b /tmp/jar.txt -X POST $BASE/api/v1/field-reports \
  -H "Content-Type: application/json" \
  -d '{"projectId":"p1","activityType":"plantation","stateId":"s-del","districtId":"d-ggn","activityDate":"2026-12-22","attendanceAdults":8,"attendanceChildren":0,"volunteerHours":5,"narrative":"Production-build end-to-end certificate check: plantation drive completed with the community."}')
RID=$(printf '%s' "$REPORT" | python3 -c "import json,sys; print(json.load(sys.stdin)['report']['id'])")
echo "report id: $RID"

curl -s -b /tmp/jar.txt -X PUT "$BASE/api/v1/field-reports?id=$RID&action=submit" > /dev/null
APPROVED=$(curl -s -b /tmp/jar.txt -X PUT "$BASE/api/v1/field-reports?id=$RID&action=approve" \
  -H "Content-Type: application/json" -d '{"note":"verified"}')
echo "approve response (certificates array):"
printf '%s' "$APPROVED" | python3 -c "import json,sys; d=json.load(sys.stdin); print(json.dumps(d.get('certificates', d), indent=1)[:600])"

CERTID=$(printf '%s' "$APPROVED" | python3 -c "
import json,sys
d=json.load(sys.stdin)
certs=d.get('certificates',[])
print(certs[0]['id'] if certs else 'NO-CERT')")
echo "certificate id: $CERTID"

echo "== public verification page =="
curl -s -o /dev/null -w "verify page: %{http_code}\n" "$BASE/verify/$CERTID"
curl -s "$BASE/api/v1/verify/$CERTID" | head -c 300
echo ""
echo "== my certificates (authenticated) =="
curl -s -b /tmp/jar.txt "$BASE/api/v1/users/me/certificates" | head -c 300
echo ""
