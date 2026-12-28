#!/bin/sh
# End-to-end smoke for the three new features on the production build:
# 1. evidence attach + reviewer download
# 2. translation workflow request -> start -> review -> publish
# 3. certificate PDF download by holder
set -e
cd /home/z/my-project/apps/web
BASE=http://localhost:3000

echo "== login as reviewer (programme_manager) =="
sleep 60            # form-class limit is 5/min/IP; start from a clean window
curl -s -c /tmp/jar.txt -X POST $BASE/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"reviewer@maiterya.example","password":"ChangeMe!Review123"}' | head -c 80
echo ""

echo "== 1. evidence attach (multipart) =="
REPORT=$(curl -s -b /tmp/jar.txt -X POST $BASE/api/v1/field-reports \
  -H "Content-Type: application/json" \
  -d '{"projectId":"p1","activityType":"plantation","stateId":"s-del","districtId":"d-ggn","activityDate":"2026-12-26","attendanceAdults":6,"attendanceChildren":0,"volunteerHours":3,"narrative":"Evidence smoke: riverside plantation."}')
RID=$(printf '%s' "$REPORT" | python3 -c "import json,sys; print(json.load(sys.stdin)['report']['id'])")
echo "report: $RID"

printf 'fake-jpeg-bytes-for-smoke' > /tmp/evidence.jpg
EV=$(curl -s -b /tmp/jar.txt -X POST "$BASE/api/v1/field-reports/evidence?id=$RID" \
  -F "file=@/tmp/evidence.jpg;type=image/jpeg" \
  -F "depictsChildren=false")
EVID=$(printf '%s' "$EV" | python3 -c "import json,sys; print(json.load(sys.stdin)['evidence']['id'])")
echo "evidence: $EVID"

curl -s -o /tmp/dl.bin -w "download as reviewer: %{http_code} (%{size_download} bytes)\n" \
  -b /tmp/jar.txt "$BASE/api/v1/field-reports/evidence/$EVID/download"
curl -s -o /dev/null -w "download unauthenticated: %{http_code} (must be 403/401)\n" \
  "$BASE/api/v1/field-reports/evidence/$EVID/download"

echo "== 2. translation workflow =="
TR=$(curl -s -b /tmp/jar.txt -X POST $BASE/api/v1/admin/translations \
  -H "Content-Type: application/json" -d '{"articleId":"art-smoke-1"}')
TRID=$(printf '%s' "$TR" | python3 -c "import json,sys; print(json.load(sys.stdin)['request']['id'])")
echo "request: $TRID"
for ACTION in start markTranslated review publish; do
  R=$(curl -s -b /tmp/jar.txt -X PUT "$BASE/api/v1/admin/translations?id=$TRID&action=$ACTION" \
    -H "Content-Type: application/json" -d '{"machineAssisted":true}')
  S=$(printf '%s' "$R" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('request',d).get('status', d))")
  echo "  $ACTION -> $S"
  sleep 14   # form-class limit 5/min/IP; sequential PUTs need >12s spacing
done

echo "== 3. certificate PDF =="
sleep 14
curl -s -b /tmp/jar.txt -X PUT "$BASE/api/v1/field-reports?id=$RID&action=submit" \
  -H "Content-Type: application/json" -d '{}' > /dev/null
sleep 14
APPROVED=$(curl -s -b /tmp/jar.txt -X PUT "$BASE/api/v1/field-reports?id=$RID&action=approve" \
  -H "Content-Type: application/json" -d '{"note":"smoke"}')
echo "approve response snippet:"
printf '%s' "$APPROVED" | head -c 200
echo ""
CERTID=$(curl -s -b /tmp/jar.txt "$BASE/api/v1/users/me/certificates" | python3 -c "import json,sys; d=json.load(sys.stdin); c=[x for x in d['certificates'] if x['fieldReportId']=='$RID']; print(c[0]['id'] if c else 'NO-CERT')")
echo "certificate: $CERTID"
curl -s -o /tmp/cert.pdf -w "pdf download: %{http_code} (%{size_download} bytes)\n" \
  -b /tmp/jar.txt "$BASE/api/v1/users/me/certificates/$CERTID/pdf"
head -c 8 /tmp/cert.pdf; echo " <- pdf magic"
