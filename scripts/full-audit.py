#!/usr/bin/env python3
"""
Full compatibility + security audit using Python urllib (curl has issues in this sandbox).
"""
import urllib.request
import urllib.error
import json
import time
import concurrent.futures

BASE = 'http://localhost:3000'
TOTAL = 0
PASSED = 0

def check(name, expected_status, actual_status):
    global TOTAL, PASSED
    TOTAL += 1
    if actual_status == expected_status:
        PASSED += 1
        print(f'  ✓ {name} → HTTP {actual_status}')
    else:
        print(f'  ✗ {name} → HTTP {actual_status} (expected {expected_status})')

def api(method, path, body=None, headers=None):
    url = f'{BASE}{path}'
    data = json.dumps(body).encode() if body else None
    hdrs = {'Content-Type': 'application/json'}
    if headers:
        hdrs.update(headers)
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    try:
        resp = urllib.request.urlopen(req, timeout=10)
        return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read())
        except:
            return e.code, {}
    except Exception as e:
        return 0, {'error': str(e)}

print('═══════════════════════════════════════════════════════════════')
print('AEGIS — FULL COMPATIBILITY + SECURITY AUDIT')
print('═══════════════════════════════════════════════════════════════')
print()

print('━━━ 1. Auth Flow ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

s, b = api('POST', '/api/bff/auth/login', {'email': 'wrong@test.com', 'password': 'wrongPassword123'})
check('Login wrong creds (anti-enum)', 401, s)

s, b = api('POST', '/api/v1/auth/signup', {'email': f'audit-{int(time.time())}@test.com', 'password': 'testPassword123!', 'organizationId': 'org_aegis_demo'})
check('Signup new user', 201, s)

s, b = api('POST', '/api/v1/auth/forgot-password', {'email': 'nonexistent@test.com'})
check('Forgot password (anti-enum)', 200, s)

s, b = api('POST', '/api/v1/auth/refresh', {'refreshToken': 'invalid'})
check('Refresh invalid token', 401, s)

print()
print('━━━ 2. Auth Enforcement (14 protected → 401) ━━━━━━━━━━━━━━━')

for path in ['/api/v1/overview', '/api/v1/licenses', '/api/v1/customers', '/api/v1/machines',
             '/api/v1/audit', '/api/v1/coupons', '/api/v1/nft/list', '/api/v1/dark-web/findings',
             '/api/v1/compliance/evidence', '/api/v1/partners', '/api/v1/lifecycle-rules',
             '/api/v1/modules', '/api/v1/webhooks/deliveries']:
    s, b = api('GET', path)
    check(f'Auth: {path}', 401, s)

print()
print('━━━ 3. Exempt Routes (→ 200) ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

s, b = api('GET', '/api/health')
check('Health', 200, s)

s, b = api('POST', '/api/v1/validate', {
    'licenseKey': 'AEGIS-7K2P-9XQR-4M1T-VBWZ',
    'fingerprint': 'sha256:9f2c4e1a7b8d3f6e5a2c9b1d4e7f8a3b6c5d2e9f1a8b4c7d3e6a9b0c1d2e3f4a5'
})
check('Validate (SDK)', 200, s)

s, b = api('POST', '/api/v1/passkey/auth/options')
check('Passkey options', 200, s)

s, b = api('GET', '/api/v1/sso/metadata')
check('SSO metadata', 200, s)

s, b = api('GET', '/api/v1/openapi')
check('OpenAPI spec', 200, s)

print()
print('━━━ 4. CSRF Protection ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

s, b = api('PATCH', '/api/v1/modules', {'key': 'dark-web', 'enabled': True})
check('CSRF: PATCH without token', 403, s)

print()
print('━━━ 5. Security Headers ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

req = urllib.request.Request(f'{BASE}/api/health')
resp = urllib.request.urlopen(req, timeout=10)
headers = dict(resp.headers)
for h in ['X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy', 'Permissions-Policy', 'Cache-Control']:
    TOTAL += 1
    if h in headers:
        PASSED += 1
        print(f'  ✓ {h}: {headers[h]}')
    else:
        print(f'  ✗ {h}: MISSING')

print()
print('━━━ 6. SDK Telemetry ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

s, b = api('POST', '/api/v1/sdk/telemetry', {
    'sdkVersion': '3.4.1', 'language': 'typescript', 'event': 'activate', 'success': True
})
check('SDK telemetry POST', 201, s)

print()
print('━━━ 7. Injection Defense ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

s, b = api('GET', '/api/v1/licenses?q=\'; DROP TABLE License;--')
check('SQL injection (auth blocks)', 401, s)

s, b = api('POST', '/api/v1/auth/signup', {
    'email': '<script>alert(1)</script>@test.com',
    'password': 'testPassword123!',
    'organizationId': 'org_aegis_demo'
})
check('XSS in email (Zod rejects)', 422, s)

s, b = api('POST', '/api/v1/auth/signup', {
    'email': 'test@test.com',
    'password': 'short',
    'organizationId': 'org_aegis_demo'
})
check('Short password rejected', 422, s)

print()
print('━━━ 8. Rate Limiting (burst 201 requests) ━━━━━━━━━━━━━━━━━━')

TOTAL += 1
ok_count = 0
rl_count = 0

def make_request(i):
    s, b = api('POST', '/api/v1/validate', {
        'licenseKey': 'AEGIS-7K2P-9XQR-4M1T-VBWZ',
        'fingerprint': 'sha256:9f2c4e1a7b8d3f6e5a2c9b1d4e7f8a3b6c5d2e9f1a8b4c7d3e6a9b0c1d2e3f4a5'
    })
    return s

with concurrent.futures.ThreadPoolExecutor(max_workers=50) as executor:
    results = list(executor.map(make_request, range(201)))

ok_count = results.count(200)
rl_count = results.count(429)

if rl_count > 0:
    PASSED += 1
    print(f'  ✓ Rate limiting: {ok_count}×200 + {rl_count}×429')
else:
    print(f'  ⚠ Rate limiting: {ok_count}×200 + {rl_count}×429 (may need more VUs)')

print()
print('━━━ 9. OpenAPI Spec ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

TOTAL += 1
s, spec = api('GET', '/api/v1/openapi')
if s == 200 and spec.get('openapi') == '3.1.0' and len(spec.get('paths', {})) > 20:
    PASSED += 1
    print(f'  ✓ OpenAPI 3.1.0 with {len(spec["paths"])} paths')
else:
    print(f'  ✗ OpenAPI spec invalid (status={s})')

print()
print('━━━ 10. DB Connectivity ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

s, b = api('GET', '/api/health')
TOTAL += 1
if s == 200 and b['data']['checks']['database']['status'] == 'healthy':
    PASSED += 1
    print(f'  ✓ Database: healthy ({b["data"]["checks"]["database"]["latencyMs"]}ms)')
else:
    print(f'  ✗ Database: unhealthy')

print()
print('━━━ 11. JWT Verification ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

TOTAL += 1
if b['data']['checks']['features']['jwt'] == 'available':
    PASSED += 1
    print('  ✓ JWT secrets configured')
else:
    print('  ✗ JWT secrets missing')

print()
print('═══════════════════════════════════════════════════════════════')
print(f'RESULT: {PASSED}/{TOTAL} checks passed')
print('═══════════════════════════════════════════════════════════════')
