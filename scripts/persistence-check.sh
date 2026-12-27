#!/bin/sh
# Persistence check: POST a volunteer application, restart the dev server,
# then list admin applications — the row must survive the process restart.
set -e
cd /home/z/my-project/apps/web

echo "== submit application =="
curl -s -X POST http://localhost:3000/api/v1/volunteers/applications \
  -H "Content-Type: application/json" \
  -d '{"name":"Persistence Check","email":"persist.check@example.org","stateId":"s-del","interests":["climate"],"availability":"weekends","preferredMode":"field","cocAccepted":true,"consent":true}' | head -c 200
echo ""

echo "== restart dev server =="
pkill -f "next dev" 2>/dev/null || true
pkill -f "next-server" 2>/dev/null || true
sleep 3
nohup npm run dev > dev.log 2>&1 &
sleep 12

echo "== admin login + list after restart =="
TOKEN=$(curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"reviewer@maiterya.example","password":"ChangeMe!Review123"}' | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
echo "token: ${TOKEN:0:12}..."
curl -s http://localhost:3000/api/v1/admin/volunteer-applications \
  -H "Cookie: maiterya_session=$TOKEN" | head -c 400
echo ""
