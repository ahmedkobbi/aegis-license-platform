#!/usr/bin/env python3
"""
Add scope checks to every requireAuth(request) call in the API routes.

For each route file, we:
  1. Find every `requireAuth(request)` call
  2. Determine the HTTP method of the handler it's in (GET = read, POST/PATCH/DELETE = write)
  3. Determine the domain from the file path (customers, licenses, wallet, etc.)
  4. Replace with `requireAuth(request, { scope: '<domain>:<read|write>' })`

SPECIAL CASES:
  - profile/* and auth/sessions and passkey/register/* and totp/verify → NO scope
    (self-service; any authenticated user can manage their own account)
  - overview, anomaly, optimization, activations/live, sse/revocations → '*:read'
    (dashboard views; any read access is sufficient)
  - revenue/* → 'revenue:read'
  - rbac/views → 'rbac:read'
  - compliance/evidence, dark-web/* → 'audit:read'
  - lifecycle-rules → 'licenses:read'
  - nft/* → 'licenses:read' or 'licenses:write'
  - partners → 'wallet:read'
  - products, policies → no scope on GET (catalog is public to org members),
    but write scope on POST
  - sdk/telemetry, usage/report → skip (these are SDK ingest endpoints that
    may use API keys, not session auth)
  - admin/machines/[id]/commands → 'machines:write'
  - entitlements/evaluate, usage/current → 'entitlements:read'
  - stripe/checkout → 'wallet:write', stripe/portal → 'wallet:read'

This is a one-time migration script. After running, the diff should be
reviewed manually before committing.
"""

import re
import os
from pathlib import Path

# Domain mapping from file path → scope resource name.
# The resource is the first path segment under /api/v1/ that matches a known scope.
DOMAIN_MAP = {
    'customers': 'customers',
    'licenses': 'licenses',
    'machines': 'machines',
    'wallet': 'wallet',
    'audit': 'audit',
    'support': 'support',
    'sdk': 'sdk',
    'webhooks': 'webhooks',
    'entitlements': 'entitlements',
    'pricing': 'pricing',
    'coupons': 'coupons',
    'sso': 'sso',
    'ztna': 'ztna',
    'cert-pins': 'certpins',
    'tamper-rules': 'tamperules',
    'ip-allowlist': 'ipallowlist',
    'nlq': 'nlq',
    'api-keys': 'apikeys',
}

# Routes that should NOT get a scope (self-service or special).
NO_SCOPE_PATHS = {
    'profile/route.ts',
    'profile/password/route.ts',
    'auth/sessions/route.ts',
    'passkey/register/options/route.ts',
    'passkey/register/verify/route.ts',
    'totp/verify/route.ts',
}

# Routes that use a specific scope regardless of domain mapping.
OVERRIDE_SCOPES = {
    'overview/route.ts': '*:read',
    'anomaly/route.ts': '*:read',
    'optimization/route.ts': '*:read',
    'activations/live/route.ts': '*:read',
    'sse/revocations/route.ts': '*:read',
    'revenue/churn/route.ts': 'revenue:read',
    'revenue/cohorts/route.ts': 'revenue:read',
    'revenue/health/route.ts': 'revenue:read',
    'revenue/nrr/route.ts': 'revenue:read',
    'revenue/segments/route.ts': 'revenue:read',
    'revenue/summary/route.ts': 'revenue:read',
    'revenue/waterfall/route.ts': 'revenue:read',
    'rbac/views/route.ts': 'rbac:read',
    'compliance/evidence/route.ts': 'audit:read',
    'dark-web/scan/route.ts': 'audit:read',
    'dark-web/findings/route.ts': 'audit:read',
    'lifecycle-rules/route.ts': 'licenses:read',
    'partners/route.ts': 'wallet:read',
    'entitlements/evaluate/route.ts': 'entitlements:read',
    'usage/current/route.ts': 'entitlements:read',
    'auto-respond/history/route.ts': 'support:read',
    'nft/list/route.ts': 'licenses:read',
    'nft/mint/route.ts': 'licenses:write',
    'nft/transfer/route.ts': 'licenses:write',
    'stripe/checkout/route.ts': 'wallet:write',
    'stripe/portal/route.ts': 'wallet:read',
}

# Routes to SKIP entirely (they use API keys, not session auth, or are
# public endpoints that shouldn't require auth at all).
SKIP_PATHS = {
    'sdk/telemetry/route.ts',
    'usage/report/route.ts',
}


def get_domain_from_path(rel_path: str) -> str | None:
    """Extract the domain from the file path."""
    parts = rel_path.split('/')
    for part in parts:
        if part in DOMAIN_MAP:
            return DOMAIN_MAP[part]
    return None


def find_handler_method(content: str, call_pos: int) -> str | None:
    """Find the HTTP method of the handler containing this requireAuth call."""
    # Search backwards for 'export async function GET/POST/PATCH/DELETE'
    before = content[:call_pos]
    match = list(re.finditer(r'export async function (GET|POST|PATCH|DELETE|PUT)\s*\(', before))
    if match:
        return match[-1].group(1)
    return None


def process_file(filepath: Path, base: str) -> list[str]:
    """Process a single file. Returns list of changes made."""
    rel = str(filepath.relative_to(base))
    content = filepath.read_text()
    changes = []

    # Skip if in NO_SCOPE or SKIP paths
    if rel in NO_SCOPE_PATHS or rel in SKIP_PATHS:
        return []

    # Find all requireAuth(request) calls (without scope)
    pattern = r'requireAuth\(request\)'
    matches = list(re.finditer(pattern, content))
    if not matches:
        return []

    new_content = content
    offset = 0

    for match in matches:
        pos = match.start() + offset
        method = find_handler_method(new_content, pos)

        if not method:
            continue

        # Determine scope
        if rel in OVERRIDE_SCOPES:
            scope = OVERRIDE_SCOPES[rel]
        else:
            domain = get_domain_from_path(rel)
            if not domain:
                continue
            # GET = read, POST/PATCH/DELETE/PUT = write
            if method == 'GET':
                scope = f'{domain}:read'
            else:
                scope = f'{domain}:write'

        # Replace
        replacement = f'requireAuth(request, {{ scope: \'{scope}\' }})'
        new_content = new_content[:pos] + replacement + new_content[pos + len(match.group()):]
        offset += len(replacement) - len(match.group())
        changes.append(f'  {rel} [{method}] → {scope}')

    if changes:
        filepath.write_text(new_content)

    return changes


def main():
    base = Path('/home/z/my-project/src/app/api/v1')
    all_changes = []

    for filepath in sorted(base.rglob('route.ts')):
        changes = process_file(filepath, base)
        all_changes.extend(changes)

    print(f'\n✓ Processed {len(all_changes)} requireAuth calls:')
    for c in all_changes:
        print(c)


if __name__ == '__main__':
    main()
