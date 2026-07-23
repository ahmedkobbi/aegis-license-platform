#!/usr/bin/env python3
"""Fix GET handlers without request param so requireAuth can work."""
import os
import re

# Routes where GET() needs to become GET(request: Request)
# Only non-exempt routes
ROUTES_TO_FIX = [
    'src/app/api/v1/revenue/churn/route.ts',
    'src/app/api/v1/revenue/summary/route.ts',
    'src/app/api/v1/revenue/cohorts/route.ts',
    'src/app/api/v1/revenue/waterfall/route.ts',
    'src/app/api/v1/revenue/nrr/route.ts',
    'src/app/api/v1/revenue/health/route.ts',
    'src/app/api/v1/revenue/segments/route.ts',
    'src/app/api/v1/wallet/balance/route.ts',
    'src/app/api/v1/overview/route.ts',
    'src/app/api/v1/optimization/route.ts',
    'src/app/api/v1/auto-respond/history/route.ts',
    'src/app/api/v1/webhooks/route.ts',
    'src/app/api/v1/anomaly/route.ts',
    'src/app/api/v1/cert-pins/route.ts',
    'src/app/api/v1/activations/live/route.ts',
    'src/app/api/v1/audit/verify/route.ts',
    'src/app/api/v1/ip-allowlist/route.ts',
    'src/app/api/v1/api-keys/route.ts',
    'src/app/api/v1/tamper-rules/route.ts',
    'src/app/api/v1/sdk/builds/route.ts',
    'src/app/api/v1/rbac/views/route.ts',
    'src/app/api/v1/nlq/history/route.ts',
    'src/app/api/v1/pricing/models/route.ts',
]

count = 0
for filepath in ROUTES_TO_FIX:
    if not os.path.exists(filepath):
        continue
    with open(filepath) as f:
        content = f.read()

    # Replace GET() with GET(request: Request)
    new_content = content.replace('export async function GET() {', 'export async function GET(request: Request) {')

    if new_content != content:
        with open(filepath, 'w') as f:
            f.write(new_content)
        print(f'fixed: {filepath}')
        count += 1

print(f'\nTotal: {count} routes fixed')
