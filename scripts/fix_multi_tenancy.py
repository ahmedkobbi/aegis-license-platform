#!/usr/bin/env python3
"""
Replace hardcoded ORG_ID = 'org_aegis_demo' with dynamic getOrgIdFromAuth(auth).
Only modifies routes that already call requireAuth() and have the auth result.
"""
import os
import re

# Files to fix — these have `const ORG_ID = 'org_aegis_demo'` and already
# call requireAuth with an `auth` variable.
FILES = [
    'src/app/api/v1/api-keys/route.ts',
    'src/app/api/v1/products/route.ts',
    'src/app/api/v1/coupons/route.ts',
    'src/app/api/v1/coupons/validate/route.ts',
    'src/app/api/v1/coupons/redeem/route.ts',
    'src/app/api/v1/cert-pins/route.ts',
    'src/app/api/v1/tamper-rules/route.ts',
    'src/app/api/v1/modules/health/route.ts',
    'src/app/api/v1/scim/v2/Users/route.ts',
    'src/app/api/v1/scim/v2/Users/[id]/route.ts',
]

count = 0
for filepath in FILES:
    if not os.path.exists(filepath):
        continue
    with open(filepath) as f:
        content = f.read()

    # Replace the constant declaration with an import + dynamic extraction
    # Pattern 1: const ORG_ID = 'org_aegis_demo';
    if "const ORG_ID = 'org_aegis_demo';" in content:
        # Add import at the top (after the last import line)
        last_import = list(re.finditer(r"^import .*?;$", content, re.MULTILINE))[-1]
        insert_pos = last_import.end()
        content = content[:insert_pos] + "\nimport { getOrgIdFromAuth } from '@/lib/tenant';" + content[insert_pos:]

        # Replace the constant with a dynamic call
        # We need to find where auth is available and replace ORG_ID with getOrgIdFromAuth(auth)
        # Simplest: replace the const declaration with nothing, then replace all ORG_ID usages
        content = content.replace("const ORG_ID = 'org_aegis_demo';\n", "")
        content = content.replace("const ORG_ID = 'org_aegis_demo';", "")

        # Now replace all ORG_ID usages with getOrgIdFromAuth(auth)
        # But only in function bodies where auth is available
        content = re.sub(r'\bORG_ID\b', 'getOrgIdFromAuth(auth)', content)

        with open(filepath, 'w') as f:
            f.write(content)
        print(f'fixed: {filepath}')
        count += 1

# Also fix inline 'org_aegis_demo' references in audit log data
INLINE_FILES = [
    'src/app/api/v1/licenses/route.ts',
    'src/app/api/v1/licenses/deactivate/route.ts',
    'src/app/api/v1/licenses/activate/route.ts',
    'src/app/api/v1/licenses/heartbeat/route.ts',
    'src/app/api/v1/admin/machines/[machineId]/commands/route.ts',
    'src/app/api/v1/cert-pins/rotate/route.ts',
    'src/app/api/v1/sdk/generate/route.ts',
    'src/app/api/v1/audit/route.ts',
    'src/app/api/v1/entitlements/evaluate/route.ts',
    'src/app/api/v1/sdk/builds/route.ts',
    'src/app/api/v1/modules/route.ts',
    'src/app/api/v1/dark-web/scan/route.ts',
    'src/app/api/v1/nft/mint/route.ts',
    'src/app/api/v1/nft/list/route.ts',
    'src/app/api/v1/nft/transfer/route.ts',
    'src/app/api/v1/compliance/evidence/route.ts',
    'src/app/api/v1/partners/route.ts',
    'src/app/api/v1/lifecycle-rules/route.ts',
    'src/app/api/v1/webhooks/route.ts',
    'src/app/api/v1/webhooks/simulate/route.ts',
    'src/app/api/v1/webhooks/replay/route.ts',
    'src/app/api/v1/webhooks/deliveries/route.ts',
    'src/app/api/v1/overview/route.ts',
    'src/app/api/v1/anomaly/route.ts',
    'src/app/api/v1/optimization/route.ts',
    'src/app/api/v1/activations/live/route.ts',
    'src/app/api/v1/audit/verify/route.ts',
    'src/app/api/v1/ip-allowlist/route.ts',
    'src/app/api/v1/ztna/sessions/route.ts',
    'src/app/api/v1/ztna/device-posture/route.ts',
    'src/app/api/v1/sso/route.ts',
    'src/app/api/v1/sso/acs/route.ts',
    'src/app/api/v1/totp/enroll/route.ts',
    'src/app/api/v1/totp/verify/route.ts',
    'src/app/api/v1/wallet/withdraw/route.ts',
    'src/app/api/v1/wallet/withdraw/approve/route.ts',
    'src/app/api/v1/auto-respond/history/route.ts',
    'src/app/api/v1/support/tickets/route.ts',
    'src/app/api/v1/support/auto-respond/route.ts',
    'src/app/api/v1/customers/route.ts',
    'src/app/api/v1/customers/[customerId]/locale/route.ts',
    'src/app/api/v1/machines/route.ts',
    'src/app/api/v1/policies/route.ts',
    'src/app/api/v1/wallet/balance/route.ts',
    'src/app/api/v1/wallet/transactions/route.ts',
    'src/app/api/v1/wallet/deposits/route.ts',
    'src/app/api/v1/wallet/export/route.ts',
    'src/app/api/v1/usage/current/route.ts',
    'src/app/api/v1/usage/report/route.ts',
    'src/app/api/v1/stripe/checkout/route.ts',
    'src/app/api/v1/stripe/portal/route.ts',
    'src/app/api/v1/pricing/models/route.ts',
    'src/app/api/v1/pricing/preview/route.ts',
    'src/app/api/v1/rbac/views/route.ts',
    'src/app/api/v1/nlq/query/route.ts',
    'src/app/api/v1/nlq/history/route.ts',
    'src/app/api/v1/sdk/version/route.ts',
    'src/app/api/v1/privacy/route.ts',
    'src/app/api/v1/sse/revocations/route.ts',
    'src/app/api/v1/licenses/bulk-issue/route.ts',
    'src/app/api/v1/licenses/rotate/route.ts',
    'src/app/api/v1/licenses/commands/[commandId]/ack/route.ts',
    'src/app/api/v1/revenue/summary/route.ts',
    'src/app/api/v1/revenue/waterfall/route.ts',
    'src/app/api/v1/revenue/nrr/route.ts',
    'src/app/api/v1/revenue/cohorts/route.ts',
    'src/app/api/v1/revenue/segments/route.ts',
    'src/app/api/v1/revenue/health/route.ts',
    'src/app/api/v1/revenue/churn/route.ts',
    'src/app/api/v1/passkey/register/options/route.ts',
    'src/app/api/v1/passkey/register/verify/route.ts',
    'src/app/api/v1/passkey/auth/options/route.ts',
    'src/app/api/v1/passkey/auth/verify/route.ts',
    'src/app/api/v1/auth/sessions/route.ts',
    'src/app/api/v1/totp/backup-codes/route.ts',
    'src/app/api/v1/tamper-rules/route.ts',
    'src/app/api/v1/coupons/redeem/route.ts',
    'src/app/api/v1/coupons/validate/route.ts',
    'src/app/api/v1/coupons/route.ts',
    'src/app/api/v1/cert-pins/route.ts',
    'src/app/api/v1/cert-pins/rotate/route.ts',
]

for filepath in INLINE_FILES:
    if not os.path.exists(filepath):
        continue
    with open(filepath) as f:
        content = f.read()

    if 'org_aegis_demo' not in content:
        continue

    # Add import if not present
    if "from '@/lib/tenant'" not in content:
        # Find the last import line
        imports = list(re.finditer(r"^import .*?;$", content, re.MULTILINE))
        if imports:
            insert_pos = imports[-1].end()
            content = content[:insert_pos] + "\nimport { getOrgIdFromAuth } from '@/lib/tenant';" + content[insert_pos:]

    # Replace inline organizationId: 'org_aegis_demo' with organizationId: getOrgIdFromAuth(auth)
    # Only when auth is available (the route calls requireAuth)
    if 'auth.ok' in content or 'auth.user' in content:
        content = content.replace("organizationId: 'org_aegis_demo'", "organizationId: getOrgIdFromAuth(auth)")
        content = content.replace("where: { organizationId: 'org_aegis_demo'", "where: { organizationId: getOrgIdFromAuth(auth)")
        content = content.replace("'org_aegis_demo'", "getOrgIdFromAuth(auth)")  # catch remaining

    with open(filepath, 'w') as f:
        f.write(content)
    count += 1

print(f'\nTotal: {count} files fixed')
