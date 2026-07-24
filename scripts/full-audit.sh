#!/bin/bash
# Full compatibility + security test suite
cd /home/z/my-project

echo "═══════════════════════════════════════════════════════════════"
echo "AEGIS — FULL COMPATIBILITY + SECURITY AUDIT"
echo "═══════════════════════════════════════════════════════════════"
echo ""

TOTAL=0
PASSED=0

check() {
  TOTAL=$((TOTAL+1))
  if [ "$2" = "$3" ]; then
    PASSED=$((PASSED+1))
    echo "  ✓ $1 → HTTP $2"
  else
    echo "  ✗ $1 → HTTP $2 (expected $3)"
  fi
}

echo "━━━ 1. Auth Flow ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" \
  -d '{"email":"wrong@test.com","password":"wrongPassword123"}' \
  http://localhost:3000/api/bff/auth/login)
check "Login wrong creds (anti-enum)" "$HTTP" "401"

HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" \
  -d '{"email":"test-final@audit.com","password":"testPassword123!","organizationId":"org_aegis_demo"}' \
  http://localhost:3000/api/v1/auth/signup)
check "Signup new user" "$HTTP" "201"

HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" \
  -d '{"email":"nonexistent@test.com"}' \
  http://localhost:3000/api/v1/auth/forgot-password)
check "Forgot password (anti-enum)" "$HTTP" "200"

HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" \
  -d '{"refreshToken":"invalid"}' \
  http://localhost:3000/api/v1/auth/refresh)
check "Refresh invalid token" "$HTTP" "401"

echo ""
echo "━━━ 2. Auth Enforcement (14 protected → 401) ━━━━━━━━━━━━━━━"
for path in /api/v1/overview /api/v1/licenses /api/v1/customers /api/v1/machines \
  /api/v1/audit /api/v1/coupons /api/v1/nft/list /api/v1/dark-web/findings \
  /api/v1/compliance/evidence /api/v1/partners /api/v1/lifecycle-rules \
  /api/v1/modules /api/v1/webhooks/deliveries; do
  HTTP=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000$path)
  check "Auth: $path" "$HTTP" "401"
done

echo ""
echo "━━━ 3. Exempt Routes (→ 200) ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
HTTP=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/health)
check "Health" "$HTTP" "200"

HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" \
  -d '{"licenseKey":"AEGIS-7K2P-9XQR-4M1T-VBWZ","fingerprint":"sha256:9f2c4e1a7b8d3f6e5a2c9b1d4e7f8a3b6c5d2e9f1a8b4c7d3e6a9b0c1d2e3f4a5"}' \
  http://localhost:3000/api/v1/validate)
check "Validate (SDK)" "$HTTP" "200"

HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/v1/passkey/auth/options)
check "Passkey options" "$HTTP" "200"

HTTP=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/v1/sso/metadata)
check "SSO metadata" "$HTTP" "200"

HTTP=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/v1/openapi)
check "OpenAPI spec" "$HTTP" "200"

echo ""
echo "━━━ 4. CSRF Protection ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X PATCH -H "Content-Type: application/json" \
  -d '{"key":"dark-web","enabled":true}' \
  http://localhost:3000/api/v1/modules)
check "CSRF: PATCH without token" "$HTTP" "403"

echo ""
echo "━━━ 5. Security Headers ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
HEADERS=$(curl -s -I http://localhost:3000/api/health)
for h in "X-Content-Type-Options" "X-Frame-Options" "Referrer-Policy" "Permissions-Policy" "Cache-Control"; do
  TOTAL=$((TOTAL+1))
  if echo "$HEADERS" | grep -qi "$h:"; then
    PASSED=$((PASSED+1))
    VAL=$(echo "$HEADERS" | grep -i "^$h:" | head -1 | tr -d '\r')
    echo "  ✓ $VAL"
  else
    echo "  ✗ $h: MISSING"
  fi
done

echo ""
echo "━━━ 6. SDK Telemetry ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" \
  -d '{"sdkVersion":"3.4.1","language":"typescript","event":"activate","success":true}' \
  http://localhost:3000/api/v1/sdk/telemetry)
check "SDK telemetry POST" "$HTTP" "201"

echo ""
echo "━━━ 7. Rate Limiting ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
TOTAL=$((TOTAL+1))
OK=0
RL=0
for i in $(seq 1 201); do
  HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" \
    -d '{"licenseKey":"AEGIS-7K2P-9XQR-4M1T-VBWZ","fingerprint":"sha256:9f2c4e1a7b8d3f6e5a2c9b1d4e7f8a3b6c5d2e9f1a8b4c7d3e6a9b0c1d2e3f4a5"}' \
    http://localhost:3000/api/v1/validate)
  [ "$HTTP" = "200" ] && OK=$((OK+1))
  [ "$HTTP" = "429" ] && RL=$((RL+1))
done
if [ "$RL" -gt 0 ]; then
  PASSED=$((PASSED+1))
  echo "  ✓ Rate limiting: $OK×200 + $RL×429"
else
  echo "  ⚠ Rate limiting: $OK×200 + $RL×429 (no 429 detected)"
fi

echo ""
echo "━━━ 8. Injection Defense ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
HTTP=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:3000/api/v1/licenses?q='; DROP TABLE License;--")
check "SQL injection (auth blocks first)" "$HTTP" "401"

HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" \
  -d '{"email":"<script>alert(1)</script>@test.com","password":"testPassword123!","organizationId":"org_aegis_demo"}' \
  http://localhost:3000/api/v1/auth/signup)
check "XSS in email (Zod rejects)" "$HTTP" "422"

HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"short","organizationId":"org_aegis_demo"}' \
  http://localhost:3000/api/v1/auth/signup)
check "Short password rejected" "$HTTP" "422"

echo ""
echo "━━━ 9. OpenAPI Spec Validation ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
TOTAL=$((TOTAL+1))
SPEC=$(curl -s http://localhost:3000/api/v1/openapi)
if echo "$SPEC" | python3 -c "import json,sys; d=json.load(sys.stdin); assert d['openapi']=='3.1.0'; assert 'paths' in d; assert len(d['paths'])>20; print('OK')" 2>/dev/null; then
  PASSED=$((PASSED+1))
  echo "  ✓ OpenAPI 3.1.0 with $(echo $SPEC | python3 -c 'import json,sys; print(len(json.load(sys.stdin)["paths"]))') paths"
else
  echo "  ✗ OpenAPI spec invalid"
fi

echo ""
echo "═══════════════════════════════════════════════════════════════"
echo "RESULT: $PASSED/$TOTAL checks passed"
echo "═══════════════════════════════════════════════════════════════"
