#!/usr/bin/env python3
"""
Apply requireAuth to all authenticated API routes.

Strategy:
  - For each route file, add `import { requireAuth } from '@/lib/session';`
  - At the start of each handler (GET/POST/PUT/PATCH/DELETE), add:
      const auth = await requireAuth(request);
      if (!auth.ok) return auth.response!;
  - Skip exempt routes (auth endpoints, webhooks, SCIM, SDK endpoints)
"""
import os
import re

# Routes that are EXEMPT from requireAuth (they authenticate differently)
EXEMPT_ROUTES = {
    'src/app/api/health/route.ts',  # health check
    'src/app/api/route.ts',  # root
    'src/app/api/bff/auth/login/route.ts',  # login itself
    'src/app/api/bff/auth/logout/route.ts',  # logout
    'src/app/api/v1/auth/signup/route.ts',
    'src/app/api/v1/auth/forgot-password/route.ts',
    'src/app/api/v1/auth/reset-password/route.ts',
    'src/app/api/v1/auth/verify-email/route.ts',
    'src/app/api/v1/auth/refresh/route.ts',  # token refresh
    'src/app/api/v1/sso/acs/route.ts',  # SAML ACS
    'src/app/api/v1/sso/metadata/route.ts',  # SP metadata (public)
    'src/app/api/v1/webhooks/stripe/route.ts',  # webhook (sig verified)
    'src/app/api/v1/webhooks/nowpayments/route.ts',  # webhook (sig verified)
    'src/app/api/v1/scim/v2/Users/route.ts',  # SCIM (bearer verified)
    'src/app/api/v1/scim/v2/Users/[id]/route.ts',  # SCIM (bearer verified)
    'src/app/api/v1/validate/route.ts',  # SDK (license key)
    'src/app/api/v1/licenses/activate/route.ts',  # SDK (license key)
    'src/app/api/v1/licenses/heartbeat/route.ts',  # SDK (certificate)
    'src/app/api/v1/licenses/deactivate/route.ts',  # SDK (license key)
    'src/app/api/v1/auth/sessions/route.ts',  # uses cookie directly
    'src/app/api/bff/auth/me/route.ts',  # uses cookie directly
    'src/app/api/oauth/device/code/route.ts',  # OAuth device flow
    'src/app/api/oauth/device/token/route.ts',  # OAuth device flow
    'src/app/api/v1/totp/enroll/route.ts',  # uses session internally
    'src/app/api/v1/totp/verify/route.ts',  # uses session internally
    'src/app/api/v1/totp/backup-codes/route.ts',  # uses session internally
    'src/app/api/v1/passkey/auth/options/route.ts',  # passkey challenge
    'src/app/api/v1/passkey/auth/verify/route.ts',  # passkey verify
    'src/app/api/v1/passkey/register/options/route.ts',  # passkey challenge
    'src/app/api/v1/passkey/register/verify/route.ts',  # passkey verify
    'src/app/api/v1/sdk/version/route.ts',  # public version info
    'src/app/api/v1/privacy/route.ts',  # public privacy policy
}

def process_file(filepath):
    """Add requireAuth to all handlers in a route file."""
    if filepath in EXEMPT_ROUTES:
        return False

    with open(filepath) as f:
        content = f.read()

    # Already has requireAuth?
    if 'requireAuth' in content:
        return False

    # Add import
    # Find the last import line and add after it
    import_lines = re.findall(r'^import .*?;$', content, re.MULTILINE)
    if not import_lines:
        return False

    last_import = import_lines[-1]
    content = content.replace(
        last_import,
        last_import + "\nimport { requireAuth } from '@/lib/session';",
        1  # only first occurrence
    )

    # Add auth check to each handler
    # Pattern: export async function HANDLER(request: Request, ...) {
    # or:     export async function HANDLER() {
    handler_pattern = re.compile(
        r'(export async function (?:GET|POST|PUT|PATCH|DELETE)(?:\([^)]*\))?\s*\{)'
    )

    def add_auth_check(match):
        handler = match.group(0)
        # Check if handler takes `request` parameter
        if 'request' in handler or 'request: Request' in handler or 'request: NextRequest' in handler:
            return handler + "\n  const auth = await requireAuth(request);\n  if (!auth.ok) return auth.response!;\n"
        else:
            # Handler doesn't take request — skip (can't auth without it)
            return handler

    content = handler_pattern.sub(add_auth_check, content)

    with open(filepath, 'w') as f:
        f.write(content)
    return True

# Find all route files
count = 0
skipped = 0
for root, dirs, files in os.walk('src/app/api'):
    for f in files:
        if f == 'route.ts':
            filepath = os.path.join(root, f)
            if process_file(filepath):
                print(f'auth added: {filepath}')
                count += 1
            else:
                skipped += 1

print(f'\nTotal: {count} routes secured, {skipped} exempt/skipped')
