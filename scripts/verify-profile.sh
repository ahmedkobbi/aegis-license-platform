#!/usr/bin/env bash
# Verify the profile module end-to-end.
# Run from /home/z/my-project

set -uo pipefail

BASE="http://localhost:3000"
COOKIE_JAR_OWNER="/tmp/owner_cookies.txt"
COOKIE_JAR_CUSTOMER="/tmp/customer_cookies.txt"
COOKIE_JAR_ADMIN="/tmp/admin_cookies.txt"
rm -f "$COOKIE_JAR_OWNER" "$COOKIE_JAR_CUSTOMER" "$COOKIE_JAR_ADMIN"

# Helper: extract a cookie value from a Netscape cookie jar.
get_cookie() {
  local jar="$1" name="$2"
  awk -v n="$name" '$6 == n { print $7 }' "$jar" | tail -1
}

# Helper: emit the CSRF header flag if a token is present in the jar.
csrf_hdr() {
  local token
  token=$(get_cookie "$1" "csrf-token")
  if [ -n "$token" ]; then
    printf -- '-H\nx-csrf-token:%s\n' "$token"
  fi
}

# Helper: PATCH/POST helper that auto-adds CSRF header.
apicall() {
  local method="$1" jar="$2" url="$3"
  shift 3
  # Remaining args are passed as additional curl flags
  curl -s -b "$jar" $(csrf_hdr "$jar") -X "$method" "$BASE$url" "$@"
}

BAR="======================================================================="
echo "$BAR"
echo "  PROFILE MODULE — END-TO-END VERIFICATION"
echo "$BAR"

# Step 1
echo ""
echo "Step 1: Login as owner"
echo "-------"
OWNER_LOGIN=$(curl -s -c "$COOKIE_JAR_OWNER" -X POST "$BASE/api/bff/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"owner@aegis-demo.io","password":"AegisOwner!2026"}')
echo "$OWNER_LOGIN"

# Step 2
echo ""
echo "Step 2: Owner GET /api/v1/profile"
echo "-------"
apicall GET "$COOKIE_JAR_OWNER" "/api/v1/profile" | python3 -m json.tool 2>/dev/null

# Step 3
echo ""
echo "Step 3: Owner PATCH /api/v1/profile (name)"
echo "-------"
apicall PATCH "$COOKIE_JAR_OWNER" "/api/v1/profile" \
  -H "Content-Type: application/json" \
  -d '{"name":"Dana Whitfield-Updated"}' | python3 -m json.tool 2>/dev/null

# Step 4
echo ""
echo "Step 4: Owner PATCH /api/v1/profile (email)"
echo "-------"
apicall PATCH "$COOKIE_JAR_OWNER" "/api/v1/profile" \
  -H "Content-Type: application/json" \
  -d '{"email":"owner.new@aegis-demo.io"}' | python3 -m json.tool 2>/dev/null
apicall PATCH "$COOKIE_JAR_OWNER" "/api/v1/profile" \
  -H "Content-Type: application/json" \
  -d '{"email":"owner@aegis-demo.io"}' > /dev/null
echo "(reverted email back)"

# Step 5
echo ""
echo "Step 5: Login as customer (amelia.tan@studio-nine.co)"
echo "-------"
CUST_LOGIN=$(curl -s -c "$COOKIE_JAR_CUSTOMER" -X POST "$BASE/api/bff/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"amelia.tan@studio-nine.co","password":"AegisCustomer!2026"}')
echo "$CUST_LOGIN"

# Step 6
echo ""
echo "Step 6: Customer GET /api/v1/profile"
echo "-------"
apicall GET "$COOKIE_JAR_CUSTOMER" "/api/v1/profile" | python3 -m json.tool 2>/dev/null

# Step 7
echo ""
echo "Step 7: Customer PATCH /profile — email should be SILENTLY dropped"
echo "-------"
echo "(sending name + email=hacker@evil.com — only name should change)"
apicall PATCH "$COOKIE_JAR_CUSTOMER" "/api/v1/profile" \
  -H "Content-Type: application/json" \
  -d '{"name":"Amelia Tan-Updated","email":"hacker@evil.com"}' | python3 -m json.tool 2>/dev/null

echo ""
echo "Verify email is still amelia.tan@studio-nine.co:"
apicall GET "$COOKIE_JAR_CUSTOMER" "/api/v1/profile" | python3 -c "
import json, sys
d = json.load(sys.stdin)
print(f\"    customer.email = {d['data']['customer']['email']}\")
print(f\"    customer.name  = {d['data']['customer']['name']}\")
print(f\"    canEditEmail   = {d['data']['permissions']['canEditEmail']}\")
print(f\"    reason         = {d['data']['permissions'].get('canEditEmailReason','(none)')}\")
"

apicall PATCH "$COOKIE_JAR_CUSTOMER" "/api/v1/profile" \
  -H "Content-Type: application/json" \
  -d '{"name":"Amelia Tan"}' > /dev/null
echo "(reverted name back)"

# Step 8
echo ""
echo "Step 8: Customer tries admin endpoint — should be 403"
echo "-------"
HTTP_CODE=$(curl -s -o /tmp/resp.txt -w "%{http_code}" -b "$COOKIE_JAR_CUSTOMER" $(csrf_hdr "$COOKIE_JAR_CUSTOMER") \
  -X PATCH "$BASE/api/v1/admin/customers/cus_002/email" \
  -H "Content-Type: application/json" \
  -d '{"email":"attacker@evil.com"}')
echo "HTTP $HTTP_CODE (expected 403)"
cat /tmp/resp.txt | python3 -m json.tool 2>/dev/null

# Step 9
echo ""
echo "Step 9: Customer POST /api/v1/profile/password (correct current)"
echo "-------"
apicall POST "$COOKIE_JAR_CUSTOMER" "/api/v1/profile/password" \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"AegisCustomer!2026","newPassword":"AegisCustomer!2026-NEW"}' | python3 -m json.tool 2>/dev/null

echo ""
echo "Verify new password works (re-login):"
RELOGIN=$(curl -s -c "$COOKIE_JAR_CUSTOMER" -X POST "$BASE/api/bff/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"amelia.tan@studio-nine.co","password":"AegisCustomer!2026-NEW"}')
echo "Login response: $RELOGIN"

# Revert password
apicall POST "$COOKIE_JAR_CUSTOMER" "/api/v1/profile/password" \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"AegisCustomer!2026-NEW","newPassword":"AegisCustomer!2026"}' > /dev/null
echo "(reverted password back)"

# Step 10
echo ""
echo "Step 10: Customer password change with WRONG current password"
echo "-------"
HTTP_CODE=$(curl -s -o /tmp/resp.txt -w "%{http_code}" -b "$COOKIE_JAR_CUSTOMER" $(csrf_hdr "$COOKIE_JAR_CUSTOMER") \
  -X POST "$BASE/api/v1/profile/password" \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"wrong-password","newPassword":"AegisCustomer!2026-NEW2"}')
echo "HTTP $HTTP_CODE (expected 401)"
cat /tmp/resp.txt | python3 -m json.tool 2>/dev/null

# Step 11
echo ""
echo "Step 11: Owner PATCH /admin/customers/cus_001/email"
echo "-------"
apicall PATCH "$COOKIE_JAR_OWNER" "/api/v1/admin/customers/cus_001/email" \
  -H "Content-Type: application/json" \
  -d '{"email":"amelia.tan.new@studio-nine.co","reason":"Customer requested change via support ticket #4521"}' \
  | python3 -m json.tool 2>/dev/null
# Revert
apicall PATCH "$COOKIE_JAR_OWNER" "/api/v1/admin/customers/cus_001/email" \
  -H "Content-Type: application/json" \
  -d '{"email":"amelia.tan@studio-nine.co","reason":"Reverting after test"}' > /dev/null
echo "(reverted customer email back)"

# Step 12
echo ""
echo "Step 12: Admin (non-owner) tries customer email change — should be 403"
echo "-------"
echo "Logging in as admin@aegis-demo.io..."
ADMIN_LOGIN=$(curl -s -c "$COOKIE_JAR_ADMIN" -X POST "$BASE/api/bff/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@aegis-demo.io","password":"AegisAdmin!2026"}')
echo "Admin login: $ADMIN_LOGIN" | head -c 200
echo ""
HTTP_CODE=$(curl -s -o /tmp/resp.txt -w "%{http_code}" -b "$COOKIE_JAR_ADMIN" $(csrf_hdr "$COOKIE_JAR_ADMIN") \
  -X PATCH "$BASE/api/v1/admin/customers/cus_002/email" \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com"}')
echo "HTTP $HTTP_CODE (expected 403 — only OWNER can change customer email)"
cat /tmp/resp.txt | python3 -m json.tool 2>/dev/null

# Step 13
echo ""
echo "Step 13: Owner POST /admin/customers/cus_001/password-reset"
echo "-------"
apicall POST "$COOKIE_JAR_OWNER" "/api/v1/admin/customers/cus_001/password-reset" \
  | python3 -m json.tool 2>/dev/null

# Step 14
echo ""
echo "Step 14: Audit logs for profile activity"
echo "-------"
python3 <<'PY'
import sqlite3
db = sqlite3.connect('/home/z/my-project/db/custom.db')
db.row_factory = sqlite3.Row
rows = db.execute("""
  SELECT action, targetLabel, actorName, substr(metadata, 1, 90) as meta_preview, createdAt
  FROM AuditLog
  WHERE action LIKE 'profile.%' OR action LIKE 'customer.email%' OR action LIKE 'customer.password_reset%'
  ORDER BY createdAt DESC
  LIMIT 15
""").fetchall()
print(f"Found {len(rows)} profile-related audit entries:")
for r in rows:
    print(f"  [{r['createdAt']}] {r['action']:35s} actor={r['actorName']:30s} target={r['targetLabel']}")
    print(f"    meta: {r['meta_preview']}")
db.close()
PY

# Step 15
echo ""
echo "Step 15: Final DB state — Customer + User rows"
echo "-------"
python3 <<'PY'
import sqlite3
db = sqlite3.connect('/home/z/my-project/db/custom.db')
db.row_factory = sqlite3.Row
print("Customer rows:")
for r in db.execute("SELECT id, email, name, substr(passwordHash, 1, 25) as pwdHash, emailVerifiedAt FROM Customer WHERE id = 'cus_001'"):
    print(f"  {dict(r)}")
print("\nCUSTOMER-role User rows:")
for r in db.execute("SELECT id, email, name, role, customerId, substr(passwordHash, 1, 25) as pwdHash FROM User WHERE role = 'CUSTOMER'"):
    print(f"  {dict(r)}")
db.close()
PY

echo ""
echo "$BAR"
echo "  VERIFICATION COMPLETE"
echo "$BAR"
