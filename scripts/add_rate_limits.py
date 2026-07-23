#!/usr/bin/env python3
"""Add rate limiting to critical unprotected routes."""
import os
import re

# Routes that need rate limiting added
# Format: (file_path, rl_key_prefix, limit, window_ms)
ROUTES = [
    # SCIM — external IdP calls, could be abused
    ('src/app/api/v1/scim/v2/Users/route.ts', 'scim', 100, 60_000),
    # SSO ACS — SAML assertions, could be replayed
    ('src/app/api/v1/sso/acs/route.ts', 'sso-acs', 30, 60_000),
    # SSO configure — admin config changes
    ('src/app/api/v1/sso/route.ts', 'sso-config', 20, 60_000),
    # NLQ — expensive query execution
    ('src/app/api/v1/nlq/query/route.ts', 'nlq', 20, 60_000),
    # Coupon redeem — financial mutation
    ('src/app/api/v1/coupons/redeem/route.ts', 'coupon-redeem', 30, 60_000),
    # Coupon validate — could be brute-forced
    ('src/app/api/v1/coupons/validate/route.ts', 'coupon-validate', 60, 60_000),
    # Webhook simulate — could be abused to DDoS third parties
    ('src/app/api/v1/webhooks/simulate/route.ts', 'wh-simulate', 20, 60_000),
    # Webhook replay — same
    ('src/app/api/v1/webhooks/replay/route.ts', 'wh-replay', 20, 60_000),
    # Cert pin rotation — security-critical
    ('src/app/api/v1/cert-pins/rotate/route.ts', 'cert-rotate', 10, 60_000),
    # ZTNA session establish
    ('src/app/api/v1/ztna/sessions/route.ts', 'ztna-session', 30, 60_000),
    # SDK generate — expensive
    ('src/app/api/v1/sdk/generate/route.ts', 'sdk-gen', 10, 60_000),
    # TOTP enroll/verify — brute force defense
    ('src/app/api/v1/totp/enroll/route.ts', 'totp-enroll', 5, 60_000),
    ('src/app/api/v1/totp/verify/route.ts', 'totp-verify', 10, 60_000),
    # Passkey
    ('src/app/api/v1/passkey/register/verify/route.ts', 'passkey-reg', 10, 60_000),
    ('src/app/api/v1/passkey/auth/verify/route.ts', 'passkey-auth', 10, 60_000),
    # Auth endpoints missing rate limits
    ('src/app/api/v1/auth/reset-password/route.ts', 'reset-pw', 5, 60_000),
    ('src/app/api/v1/auth/verify-email/route.ts', 'verify-email', 10, 60_000),
    ('src/app/api/v1/auth/sessions/route.ts', 'sessions', 30, 60_000),
    # Wallet withdraw — financial
    ('src/app/api/v1/wallet/withdraw/route.ts', 'wallet-withdraw', 10, 60_000),
    ('src/app/api/v1/wallet/deposits/route.ts', 'wallet-deposit', 30, 60_000),
]

count = 0
for filepath, prefix, limit, window in ROUTES:
    if not os.path.exists(filepath):
        print(f'NOT FOUND: {filepath}')
        continue

    with open(filepath, 'r') as f:
        content = f.read()

    if 'checkRateLimit' in content:
        print(f'already has rate limit: {filepath}')
        continue

    # Add import for checkRateLimit + getClientIp if not present
    if "from '@/lib/api-middleware'" not in content:
        # Find the first import line and add before it
        import_match = re.search(r"^(import .*from '@?[^']+';)$", content, re.MULTILINE)
        if import_match:
            content = content.replace(
                import_match.group(0),
                import_match.group(0) + "\nimport { checkRateLimit, getClientIp } from '@/lib/api-middleware';"
            )
    else:
        # Check if checkRateLimit is imported
        if 'checkRateLimit' not in content.split("from '@/lib/api-middleware'")[0].split('\n')[-1]:
            # Add to existing import
            content = re.sub(
                r"import \{([^}]+)\} from '@/lib/api-middleware'",
                lambda m: "import {" + m.group(1).strip() + ", checkRateLimit, getClientIp} from '@/lib/api-middleware'",
                content
            )

    # Add rate limit check at the start of the handler
    # Find the first export async function
    handler_match = re.search(r'(export async function (?:GET|POST|PUT|PATCH|DELETE)\(request: Request[^)]*\)\s*\{)', content)
    if not handler_match:
        # Try without request param
        handler_match = re.search(r'(export async function (?:GET|POST|PUT|PATCH|DELETE)\(\)\s*\{)', content)

    if handler_match:
        insert_pos = handler_match.end()
        rl_code = f"""
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`rl:{prefix}:${{ip}}`, {{ limit: {limit}, windowMs: {window} }});
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', {{ requestId, status: 429 }});
"""
        content = content[:insert_pos] + rl_code + content[insert_pos:]

        # Need to ensure requestId is available
        if 'const requestId = generateRequestId()' not in content[:insert_pos + 500]:
            # Add it right after the rate limit
            content = content[:insert_pos] + "\n  const requestId = generateRequestId();" + content[insert_pos:]

        with open(filepath, 'w') as f:
            f.write(content)
        print(f'fixed: {filepath}')
        count += 1
    else:
        print(f'HANDLER NOT FOUND: {filepath}')

print(f'\nTotal: {count} routes fixed')
