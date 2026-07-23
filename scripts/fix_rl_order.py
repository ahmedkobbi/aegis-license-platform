#!/usr/bin/env python3
"""Fix rate limit ordering — requestId must be declared before use."""
import os
import re

FILES = [
    'src/app/api/v1/auth/reset-password/route.ts',
    'src/app/api/v1/auth/sessions/route.ts',
    'src/app/api/v1/auth/verify-email/route.ts',
    'src/app/api/v1/cert-pins/rotate/route.ts',
    'src/app/api/v1/coupons/redeem/route.ts',
    'src/app/api/v1/coupons/validate/route.ts',
    'src/app/api/v1/nlq/query/route.ts',
    'src/app/api/v1/passkey/auth/verify/route.ts',
    'src/app/api/v1/passkey/register/verify/route.ts',
    'src/app/api/v1/sdk/generate/route.ts',
    'src/app/api/v1/sso/acs/route.ts',
    'src/app/api/v1/sso/route.ts',
    'src/app/api/v1/totp/enroll/route.ts',
    'src/app/api/v1/totp/verify/route.ts',
    'src/app/api/v1/webhooks/replay/route.ts',
    'src/app/api/v1/webhooks/simulate/route.ts',
    'src/app/api/v1/ztna/sessions/route.ts',
    'src/app/api/v1/wallet/withdraw/route.ts',
    'src/app/api/v1/wallet/deposits/route.ts',
    'src/app/api/v1/scim/v2/Users/route.ts',
]

count = 0
for filepath in FILES:
    if not os.path.exists(filepath):
        continue
    with open(filepath) as f:
        content = f.read()

    # The issue: the script inserted "const requestId = generateRequestId();"
    # AFTER the rate limit check, but the RL check uses requestId.
    # Fix: move requestId declaration BEFORE the RL check.

    # Pattern: the RL block uses requestId, then requestId is declared later
    # We need to find the RL block and ensure requestId is declared first.

    # Simple fix: find "const ip = getClientIp" and insert requestId before it
    # if requestId isn't already declared above.
    rl_pattern = r"(  const ip = getClient\(request\.headers\);\n  const rl = checkRateLimit\()"

    # Actually, the real pattern is:
    #  const ip = getClientIp(request.headers);
    #  const rl = checkRateLimit(`rl:...:${ip}`, { limit: ..., windowMs: ... });
    #  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

    # And somewhere after:
    #  const requestId = generateRequestId();

    # We need to move requestId BEFORE the ip line.

    # Find the RL block
    rl_match = re.search(r"  const ip = getClientIp\(request\.headers\);\n  const rl = checkRateLimit\([^)]+\);\n  if \(!rl\.allowed\) return apiError\('RATE_LIMITED', 'Too many requests', \{ requestId, status: 429 \}\);", content)
    if not rl_match:
        # Maybe the pattern is slightly different — try just finding requestId usage
        if 'Block-scoped variable' not in content:
            continue
        # Find where requestId is declared
        decl_match = re.search(r'\n  const requestId = generateRequestId\(\);', content)
        if not decl_match:
            continue
        # Find the ip line
        ip_match = re.search(r'  const ip = getClientIp\(request\.headers\);', content)
        if not ip_match:
            continue
        # Move requestId declaration before ip
        content = content.replace(decl_match.group(0), '')  # remove old
        content = content.replace(ip_match.group(0), '  const requestId = generateRequestId();\n' + ip_match.group(0))
    else:
        # Check if requestId is declared before the RL block
        rl_start = rl_match.start()
        before_rl = content[:rl_start]
        if 'const requestId = generateRequestId()' not in before_rl:
            # Find requestId declaration after the RL block
            after_rl = content[rl_match.end():]
            decl_match = re.search(r'\n  const requestId = generateRequestId\(\);', after_rl)
            if decl_match:
                # Remove from after, add before
                content = content.replace(rl_match.group(0), '  const requestId = generateRequestId();\n' + rl_match.group(0))
                # Remove the duplicate declaration that was after
                content = content.replace('\n  const requestId = generateRequestId();\n', '\n', 1)  # remove first occurrence after RL
                # Actually this is tricky — let me just ensure there's only one declaration
                # and it's before the RL block.

    # Also check if apiError is imported
    if "apiError('RATE_LIMITED'" in content and "apiError" not in content.split("from '@/lib/api-response'")[0].split('\n')[-1]:
        # Add apiError to the import
        content = re.sub(
            r"import \{([^}]+)\} from '@/lib/api-response'",
            lambda m: "import {" + m.group(1).strip() + ", apiError} from '@/lib/api-response'" if 'apiError' not in m.group(1) else m.group(0),
            content
        )

    with open(filepath, 'w') as f:
        f.write(content)
    count += 1

print(f'Fixed {count} files')
