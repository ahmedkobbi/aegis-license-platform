#!/usr/bin/env python3
"""Add the requireAuth call to routes that have the import but no call."""
import os
import re

FILES = [
    'src/app/api/v1/revenue/churn/route.ts',
    'src/app/api/v1/revenue/summary/route.ts',
    'src/app/api/v1/revenue/cohorts/route.ts',
    'src/app/api/v1/revenue/waterfall/route.ts',
    'src/app/api/v1/revenue/nrr/route.ts',
    'src/app/api/v1/revenue/health/route.ts',
    'src/app/api/v1/wallet/balance/route.ts',
    'src/app/api/v1/optimization/route.ts',
    'src/app/api/v1/auto-respond/history/route.ts',
    'src/app/api/v1/anomaly/route.ts',
    'src/app/api/v1/activations/live/route.ts',
    'src/app/api/v1/audit/verify/route.ts',
    'src/app/api/v1/sdk/builds/route.ts',
    'src/app/api/v1/pricing/models/route.ts',
]

count = 0
for filepath in FILES:
    if not os.path.exists(filepath):
        continue
    with open(filepath) as f:
        content = f.read()

    if 'const auth = await requireAuth' in content:
        continue

    # Find the first handler and add auth check after the opening brace
    handler_pattern = re.compile(r'(export async function (?:GET|POST|PUT|PATCH|DELETE)\(request: Request[^)]*\)\s*\{)')
    match = handler_pattern.search(content)
    if not match:
        # Try without request param
        handler_pattern = re.compile(r'(export async function (?:GET|POST|PUT|PATCH|DELETE)\(\)\s*\{)')
        match = handler_pattern.search(content)
    if not match:
        # Try GET(request: Request) — the handler might already be fixed
        handler_pattern = re.compile(r'(export async function (?:GET|POST|PUT|PATCH|DELETE)\(request: Request\)\s*\{)')
        match = handler_pattern.search(content)
    
    if not match:
        print(f'HANDLER NOT FOUND: {filepath}')
        continue

    insert_pos = match.end()
    auth_check = "\n  const auth = await requireAuth(request);\n  if (!auth.ok) return auth.response!;\n"
    content = content[:insert_pos] + auth_check + content[insert_pos:]

    with open(filepath, 'w') as f:
        f.write(content)
    print(f'fixed: {filepath}')
    count += 1

print(f'\nTotal: {count} routes fixed')
