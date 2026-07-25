#!/usr/bin/env bash
# Verify the auth flows (#1 verify-email, #2 reset-password, #4 refresh rotation):
#   A. Refresh rotation: login → POST /auth/refresh → new tokens issued, old revoked
#   B. Reuse detection: replay the OLD refresh token → entire family revoked
#   C. Email verification: generate a verify token via signup, consume it
#   D. Password reset: owner-initiated reset → consume token → password changes

set -uo pipefail
BASE="http://localhost:3000"
COOKIE_JAR="/tmp/auth_verify_cookies.txt"
rm -f "$COOKIE_JAR"

get_cookie() { awk -v n="$2" '$6 == n { print $7 }' "$1" | tail -1; }

echo "═══════════════════════════════════════════════════════════════════════"
echo "  AUTH FLOWS — VERIFY EMAIL + RESET PASSWORD + REFRESH ROTATION"
echo "═══════════════════════════════════════════════════════════════════════"

# ── A + B: Refresh token rotation + reuse detection ──────────────────────
echo ""
echo "── A. Refresh rotation ──────────────────────────────────────────────"
echo "Login as owner..."
curl -s -c "$COOKIE_JAR" -X POST "$BASE/api/bff/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"owner@aegis-demo.io","password":"AegisOwner!2026"}' > /dev/null

REFRESH_TOKEN=$(get_cookie "$COOKIE_JAR" "aegis_refresh_token")
echo "Got refresh token: ${REFRESH_TOKEN:0:40}..."

echo ""
echo "POST /auth/refresh (rotation)..."
REFRESH_RESP=$(curl -s -X POST "$BASE/api/v1/auth/refresh" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$REFRESH_TOKEN\"}")
echo "$REFRESH_RESP" | python3 -m json.tool 2>/dev/null

NEW_REFRESH=$(echo "$REFRESH_RESP" | python3 -c "import sys, json; print(json.load(sys.stdin).get('data',{}).get('refreshToken',''))" 2>/dev/null)
echo ""
echo "Got NEW refresh token: ${NEW_REFRESH:0:40}..."

# Inspect DB: old token should be revoked, new should be active
echo ""
echo "DB state after rotation (RefreshToken rows for this user):"
python3 <<'PY'
import sqlite3
db = sqlite3.connect('/home/z/my-project/db/custom.db')
db.row_factory = sqlite3.Row
for r in db.execute("""
  SELECT substr(tokenHash, 1, 16) as hash_prefix, family, revokedAt IS NOT NULL as revoked, replacedById IS NOT NULL as replaced
  FROM RefreshToken
  ORDER BY createdAt DESC LIMIT 5
"""):
    print(f"  {dict(r)}")
db.close()
PY

echo ""
echo "── B. Reuse detection (replay OLD refresh token) ───────────────────"
echo "Replaying the OLD (now-revoked) token — should trigger family-wide revoke..."
REUSE_RESP=$(curl -s -X POST "$BASE/api/v1/auth/refresh" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$REFRESH_TOKEN\"}")
echo "$REUSE_RESP" | python3 -m json.tool 2>/dev/null

echo ""
echo "Try the NEW token too — should ALSO fail (family was revoked):"
REUSE_RESP2=$(curl -s -X POST "$BASE/api/v1/auth/refresh" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$NEW_REFRESH\"}")
echo "$REUSE_RESP2" | python3 -m json.tool 2>/dev/null

echo ""
echo "DB state after reuse (all family tokens should be revoked):"
python3 <<'PY'
import sqlite3
db = sqlite3.connect('/home/z/my-project/db/custom.db')
db.row_factory = sqlite3.Row
for r in db.execute("""
  SELECT substr(tokenHash, 1, 16) as hash_prefix, family,
         COUNT(*) OVER (PARTITION BY family) as family_size,
         SUM(CASE WHEN revokedAt IS NOT NULL THEN 1 ELSE 0 END) OVER (PARTITION BY family) as revoked_count
  FROM RefreshToken
  ORDER BY createdAt DESC LIMIT 5
"""):
    print(f"  {dict(r)}")
db.close()
PY

echo ""
echo "Audit log for refresh_reuse event:"
python3 <<'PY'
import sqlite3
db = sqlite3.connect('/home/z/my-project/db/custom.db')
db.row_factory = sqlite3.Row
for r in db.execute("""
  SELECT action, actorName, targetLabel, substr(metadata, 1, 80) as meta, createdAt
  FROM AuditLog
  WHERE action = 'auth.refresh_reuse'
  ORDER BY createdAt DESC LIMIT 3
"""):
    print(f"  {dict(r)}")
db.close()
PY

# ── C: Email verification flow ───────────────────────────────────────────
echo ""
echo "── C. Email verification ───────────────────────────────────────────"
echo "Generating a verify token by signing up a new user..."
SIGNUP_RESP=$(curl -s -X POST "$BASE/api/v1/auth/signup" \
  -H "Content-Type: application/json" \
  -d '{"email":"verify-test@example.com","password":"VerifyTest!2026","organizationId":"org_aegis_demo","name":"Verify Test"}')
echo "Signup: $SIGNUP_RESP"

echo ""
echo "Extract the verify token from DB (in prod this comes via email):"
VERIFY_TOKEN=$(python3 <<'PY'
import sqlite3, re
db = sqlite3.connect('/home/z/my-project/db/custom.db')
db.row_factory = sqlite3.Row
row = db.execute("SELECT currentChallenge FROM User WHERE email = 'verify-test@example.com'").fetchone()
if row and row['currentChallenge']:
    # Format: verify:<sha256(token)>
    # The token itself isn't stored — only its hash. We need to generate a fresh
    # token by simulating the signup flow's token generation. For this test we
    # instead just directly set a known token via a small script.
    print(row['currentChallenge'][:30] + '...')
db.close()
PY
)
echo "  Stored challenge: $VERIFY_TOKEN"

# Since the verify token isn't returned by signup (security: email-only), we
# generate a fresh verify token directly in the DB for testing.
echo ""
echo "Setting a known verify token in DB for test purposes..."
python3 <<'PY'
import sqlite3
from hashlib import sha256
db = sqlite3.connect('/home/z/my-project/db/custom.db')
token = 'test-verify-token-12345'
token_hash = sha256(token.encode()).hexdigest()
challenge = f'verify:{token_hash}'
db.execute("UPDATE User SET currentChallenge = ? WHERE email = 'verify-test@example.com'", (challenge,))
db.commit()
print(f'  Set challenge=verify:{token_hash[:16]}... in DB')
print(f'  Test token = {token}')
db.close()
PY

echo ""
echo "POST /auth/verify-email with the test token..."
VERIFY_RESP=$(curl -s -X POST "$BASE/api/v1/auth/verify-email" \
  -H "Content-Type: application/json" \
  -d '{"token":"test-verify-token-12345"}')
echo "$VERIFY_RESP" | python3 -m json.tool 2>/dev/null

echo ""
echo "DB state after verification:"
python3 <<'PY'
import sqlite3
db = sqlite3.connect('/home/z/my-project/db/custom.db')
db.row_factory = sqlite3.Row
for r in db.execute("SELECT email, currentChallenge, emailVerifiedAt FROM User WHERE email = 'verify-test@example.com'"):
    print(f"  {dict(r)}")
db.close()
PY

echo ""
echo "Replay the same token (should succeed neutrally but NOT re-verify):"
curl -s -X POST "$BASE/api/v1/auth/verify-email" \
  -H "Content-Type: application/json" \
  -d '{"token":"test-verify-token-12345"}' | python3 -m json.tool 2>/dev/null

# ── D: Password reset flow ───────────────────────────────────────────────
echo ""
echo "── D. Owner-initiated password reset ───────────────────────────────"
echo "Logging in as owner to initiate reset..."
curl -s -c "$COOKIE_JAR" -X POST "$BASE/api/bff/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"owner@aegis-demo.io","password":"AegisOwner!2026"}' > /dev/null
CSRF=$(get_cookie "$COOKIE_JAR" "csrf-token")

echo "Owner initiates password reset for cus_001..."
curl -s -b "$COOKIE_JAR" -H "x-csrf-token:$CSRF" -X POST \
  "$BASE/api/v1/admin/customers/cus_001/password-reset" | python3 -m json.tool 2>/dev/null

echo ""
echo "Extract the reset token from DB (in prod this comes via email):"
python3 <<'PY'
import sqlite3
from hashlib import sha256
db = sqlite3.connect('/home/z/my-project/db/custom.db')
db.row_factory = sqlite3.Row
# Get the current challenge for the customer user
row = db.execute("""
  SELECT u.id, u.currentChallenge FROM User u
  WHERE u.role = 'CUSTOMER' AND u.customerId = 'cus_001'
""").fetchone()
if row and row['currentChallenge']:
    # Replace the stored hash with a known token for testing
    token = 'test-reset-token-67890'
    token_hash = sha256(token.encode()).hexdigest()
    expires = 9999999999999  # far future
    challenge = f'pwdreset:{token_hash}:{expires}'
    db.execute("UPDATE User SET currentChallenge = ? WHERE id = ?", (challenge, row['id']))
    db.commit()
    print(f'  Replaced with known token: {token}')
    print(f'  New challenge: {challenge[:50]}...')
db.close()
PY

echo ""
echo "POST /auth/reset-password with the test token + new password..."
RESET_RESP=$(curl -s -X POST "$BASE/api/v1/auth/reset-password" \
  -H "Content-Type: application/json" \
  -d '{"token":"test-reset-token-67890","newPassword":"AegisCustomer!2026-RESET"}')
echo "$RESET_RESP" | python3 -m json.tool 2>/dev/null

echo ""
echo "Verify the customer can now log in with the NEW password:"
LOGIN_RESP=$(curl -s -X POST "$BASE/api/bff/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"amelia.tan@studio-nine.co","password":"AegisCustomer!2026-RESET"}')
echo "$LOGIN_RESP" | python3 -m json.tool 2>/dev/null

echo ""
echo "Reset customer password back to original via /profile/password..."
curl -s -c "$COOKIE_JAR" -X POST "$BASE/api/bff/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"amelia.tan@studio-nine.co","password":"AegisCustomer!2026-RESET"}' > /dev/null
CSRF=$(get_cookie "$COOKIE_JAR" "csrf-token")
curl -s -b "$COOKIE_JAR" -H "x-csrf-token:$CSRF" -X POST \
  "$BASE/api/v1/profile/password" \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"AegisCustomer!2026-RESET","newPassword":"AegisCustomer!2026"}' \
  | python3 -m json.tool 2>/dev/null

echo ""
echo "── Audit log: all auth-related events ───────────────────────────────"
python3 <<'PY'
import sqlite3
db = sqlite3.connect('/home/z/my-project/db/custom.db')
db.row_factory = sqlite3.Row
rows = db.execute("""
  SELECT action, targetLabel, actorName, createdAt
  FROM AuditLog
  WHERE action LIKE 'auth.%' OR action LIKE 'profile.password%'
  ORDER BY createdAt DESC LIMIT 12
""").fetchall()
print(f"Found {len(rows)} auth-related audit entries:")
for r in rows:
    print(f"  [{r['createdAt']}] {r['action']:35s} actor={r['actorName']:30s} target={r['targetLabel']}")
db.close()
PY

echo ""
echo "═══════════════════════════════════════════════════════════════════════"
echo "  AUTH FLOWS VERIFICATION COMPLETE"
echo "═══════════════════════════════════════════════════════════════════════"
