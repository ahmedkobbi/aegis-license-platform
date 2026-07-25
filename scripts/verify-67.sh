#!/usr/bin/env bash
# Verify #6 (audit export) + #7 (webhook retry queue) end-to-end.

set -uo pipefail
BASE="http://localhost:3000"
COOKIE_JAR="/tmp/verify67_cookies.txt"
rm -f "$COOKIE_JAR"

get_cookie() { awk -v n="$2" '$6 == n { print $7 }' "$1" | tail -1; }
csrf_hdr() { local t; t=$(get_cookie "$1" "csrf-token"); [ -n "$t" ] && printf -- '-H\nx-csrf-token:%s\n' "$t"; }
apicall() { local m="$1" jar="$2" u="$3"; shift 3; curl -s -b "$jar" $(csrf_hdr "$jar") -X "$m" "$BASE$u" "$@"; }

echo "═══════════════════════════════════════════════════════════════════════"
echo "  VERIFY #6 (AUDIT EXPORT) + #7 (WEBHOOK RETRY QUEUE)"
echo "═══════════════════════════════════════════════════════════════════════"

echo ""
echo "── Login as owner ────────────────────────────────────────────────────"
curl -s -c "$COOKIE_JAR" -X POST "$BASE/api/bff/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"owner@aegis-demo.io","password":"AegisOwner!2026"}' | python3 -m json.tool

# ── #6: Audit export ─────────────────────────────────────────────────────
echo ""
echo "── #6: Audit log export ─────────────────────────────────────────────"
echo ""
echo "  6a. CSV format (default):"
CSV_RESP=$(apicall GET "$COOKIE_JAR" "/api/v1/audit/export?format=csv" -o /tmp/audit.csv -w "%{http_code}|%{content_type}|%{header_json}")
HTTP_CODE=$(echo "$CSV_RESP" | cut -d'|' -f1)
echo "    HTTP $HTTP_CODE"
echo "    Response headers:"
apicall GET "$COOKIE_JAR" "/api/v1/audit/export?format=csv" -D /tmp/audit_headers.txt -o /dev/null
grep -i "content-type\|content-disposition\|x-aegis-export" /tmp/audit_headers.txt | sed 's/^/      /'
echo "    First 5 lines of CSV:"
head -5 /tmp/audit.csv | sed 's/^/      /'
echo "    Row count: $(($(wc -l < /tmp/audit.csv) - 1))"

echo ""
echo "  6b. JSON format:"
apicall GET "$COOKIE_JAR" "/api/v1/audit/export?format=json&from=2026-07-01T00:00:00Z" -o /tmp/audit.json -w "HTTP %{http_code}\n"
echo "    Top-level keys:"
python3 -c "
import json
with open('/tmp/audit.json') as f: d = json.load(f)
print(f'      rowCount={d[\"rowCount\"]}  exportedBy={d[\"exportedBy\"]}  filters.from={d[\"filters\"][\"from\"][:10]}')
print(f'      first row action: {d[\"rows\"][0][\"action\"] if d[\"rows\"] else \"(empty)\"}')
"

echo ""
echo "  6c. NDJSON format:"
apicall GET "$COOKIE_JAR" "/api/v1/audit/export?format=jsonl" -o /tmp/audit.ndjson -w "HTTP %{http_code}\n"
echo "    First 2 lines:"
head -2 /tmp/audit.ndjson | sed 's/^/      /'
echo "    Line count: $(wc -l < /tmp/audit.ndjson)"

echo ""
echo "  6d. Rate limit test (try 6 exports in a row — 6th should be 429):"
for i in 1 2 3 4 5 6; do
  CODE=$(apicall GET "$COOKIE_JAR" "/api/v1/audit/export?format=csv" -o /dev/null -w "%{http_code}")
  echo "    Export #$i: HTTP $CODE"
done

echo ""
echo "  6e. Audit log: the export itself was audit-logged:"
python3 <<'PY'
import sqlite3
db = sqlite3.connect('/home/z/my-project/db/custom.db')
db.row_factory = sqlite3.Row
rows = db.execute("""
  SELECT action, targetLabel, actorName, createdAt
  FROM AuditLog WHERE action = 'audit.export'
  ORDER BY createdAt DESC LIMIT 5
""").fetchall()
print(f"    Found {len(rows)} audit.export entries:")
for r in rows:
    print(f"      [{r['createdAt']}] actor={r['actorName']}  desc={r['targetLabel']}")
db.close()
PY

# ── #7: Webhook retry queue ──────────────────────────────────────────────
echo ""
echo "── #7: Webhook retry queue ──────────────────────────────────────────"

echo ""
echo "  7a. List existing webhook endpoints:"
apicall GET "$COOKIE_JAR" "/api/v1/webhooks" | python3 -c "
import json, sys
d = json.load(sys.stdin)
endpoints = d.get('data', {}).get('endpoints', d.get('data', {}).get('webhooks', []))
print(f'    Found {len(endpoints)} endpoints')
for e in endpoints[:3]:
    print(f'      id={e[\"id\"][:16]}  url={e.get(\"url\",\"?\")[:50]}  active={e.get(\"active\",True)}')
"

# Get the first endpoint ID for testing
ENDPOINT_ID=$(apicall GET "$COOKIE_JAR" "/api/v1/webhooks" | python3 -c "
import json, sys
d = json.load(sys.stdin)
endpoints = d.get('data', {}).get('endpoints', d.get('data', {}).get('webhooks', []))
print(endpoints[0]['id'] if endpoints else '')
")
echo "    Using endpoint ID: $ENDPOINT_ID"

echo ""
echo "  7b. Enqueue a delivery (POST /webhooks/deliveries):"
apicall POST "$COOKIE_JAR" "/api/v1/webhooks/deliveries" \
  -H "Content-Type: application/json" \
  -d "{\"endpointId\":\"$ENDPOINT_ID\",\"event\":\"test.manual_trigger\",\"payload\":{\"hello\":\"world\",\"ts\":\"$(date -Iseconds)\"}}" \
  | python3 -m json.tool 2>/dev/null

echo ""
echo "  7c. List deliveries (should show the new PENDING row):"
apicall GET "$COOKIE_JAR" "/api/v1/webhooks/deliveries?limit=5" | python3 -c "
import json, sys
d = json.load(sys.stdin).get('data', {})
deliveries = d.get('deliveries', [])
stats = d.get('stats', {})
print(f'    Stats: {stats}')
print(f'    Recent deliveries:')
for d in deliveries[:5]:
    print(f'      id={d[\"id\"][:16]}  event={d[\"event\"]:30s}  status={d[\"status\"]:10s}  attempts={d[\"attempts\"]}')
"

echo ""
echo "  7d. Trigger the worker (POST /cron/webhooks):"
curl -s -X POST "$BASE/api/v1/cron/webhooks?batch=10" \
  -H "x-cron-secret: dev" \
  | python3 -m json.tool 2>/dev/null

echo ""
echo "  7e. Worker audit log entry:"
python3 <<'PY'
import sqlite3
db = sqlite3.connect('/home/z/my-project/db/custom.db')
db.row_factory = sqlite3.Row
rows = db.execute("""
  SELECT action, targetLabel, metadata, createdAt
  FROM AuditLog WHERE action = 'webhook.worker.run'
  ORDER BY createdAt DESC LIMIT 3
""").fetchall()
print(f"    Found {len(rows)} worker runs:")
for r in rows:
    print(f"      [{r['createdAt']}] {r['targetLabel']}")
    print(f"        meta: {r['metadata'][:120]}")
db.close()
PY

echo ""
echo "  7f. Deliveries after worker run (status should have advanced):"
sleep 2
apicall GET "$COOKIE_JAR" "/api/v1/webhooks/deliveries?limit=5" | python3 -c "
import json, sys
d = json.load(sys.stdin).get('data', {})
deliveries = d.get('deliveries', [])
stats = d.get('stats', {})
print(f'    Stats: {stats}')
print(f'    Top 5 deliveries:')
for d in deliveries[:5]:
    code = d.get('lastResponseCode') or '—'
    err = (d.get('lastError') or '')[:50]
    print(f'      id={d[\"id\"][:16]}  event={d[\"event\"]:30s}  status={d[\"status\"]:10s}  code={code}  err={err}')
"

echo ""
echo "  7g. Test retry logic — enqueue to a deliberately-broken endpoint:"
# Create a webhook pointing to a port that refuses connection
BROKEN_ENDPOINT=$(apicall POST "$COOKIE_JAR" "/api/v1/webhooks" \
  -H "Content-Type: application/json" \
  -d '{"url":"http://localhost:9999/nothing","events":["*"],"signingSecret":"test","name":"broken-test"}' \
  | python3 -c "import json,sys; print(json.load(sys.stdin).get('data',{}).get('id',''))" 2>/dev/null)
echo "    Created broken endpoint: $BROKEN_ENDPOINT"

if [ -n "$BROKEN_ENDPOINT" ]; then
  apicall POST "$COOKIE_JAR" "/api/v1/webhooks/deliveries" \
    -H "Content-Type: application/json" \
    -d "{\"endpointId\":\"$BROKEN_ENDPOINT\",\"event\":\"test.will_fail\",\"payload\":{\"x\":1}}" \
    > /dev/null

  echo "    Triggering worker..."
  curl -s -X POST "$BASE/api/v1/cron/webhooks?batch=10" -H "x-cron-secret: dev" > /dev/null
  sleep 2

  echo "    Inspect the broken delivery — should be RETRYING with backoff:"
  apicall GET "$COOKIE_JAR" "/api/v1/webhooks/deliveries?endpointId=$BROKEN_ENDPOINT&limit=3" \
    | python3 -c "
import json, sys
d = json.load(sys.stdin).get('data', {})
for r in d.get('deliveries', [])[:3]:
    print(f'      id={r[\"id\"][:16]}  status={r[\"status\"]:10s}  attempts={r[\"attempts\"]}  next={r.get(\"nextAttemptAt\",\"?\")[:19]}  err={(r.get(\"lastError\") or \"\")[:60]}')
"

  # Clean up the broken endpoint
  apicall DELETE "$COOKIE_JAR" "/api/v1/webhooks/$BROKEN_ENDPOINT" > /dev/null
  echo "    (cleaned up broken endpoint)"
fi

echo ""
echo "═══════════════════════════════════════════════════════════════════════"
echo "  VERIFICATION COMPLETE"
echo "═══════════════════════════════════════════════════════════════════════"
