#!/usr/bin/env python3
"""Fix storeIdempotentResponse + z.record + getIdempotentResponse .body access."""
import os
import re

fixes = [
    # nowpayments: 2-arg storeIdempotent → 3-arg
    ('src/app/api/v1/webhooks/nowpayments/route.ts',
     'storeIdempotentResponse(eventKey, { received: true, credited: false });',
     'storeIdempotentResponse(eventKey, 200, { received: true, credited: false });'),
    ('src/app/api/v1/webhooks/nowpayments/route.ts',
     'storeIdempotentResponse(eventKey, { received: true, credited: true });',
     'storeIdempotentResponse(eventKey, 200, { received: true, credited: true });'),
    # stripe: same
    ('src/app/api/v1/webhooks/stripe/route.ts',
     'storeIdempotentResponse(`stripe:${event.id}`, { received: true, handled: false });',
     'storeIdempotentResponse(`stripe:${event.id}`, 200, { received: true, handled: false });'),
    ('src/app/api/v1/webhooks/stripe/route.ts',
     'storeIdempotentResponse(`stripe:${event.id}`, { received: true, handled: true });',
     'storeIdempotentResponse(`stripe:${event.id}`, 200, { received: true, handled: true });'),
    # usage/report: same
    ('src/app/api/v1/usage/report/route.ts',
     'storeIdempotentResponse(`usage:${idempotencyKey}`, result);',
     'storeIdempotentResponse(`usage:${idempotencyKey}`, 200, result);'),
    # bulk-issue: imports from wrong module + 2-arg
    ('src/app/api/v1/licenses/bulk-issue/route.ts',
     "import { apiSuccess, apiError, apiValidationError, generateRequestId, getIdempotentResponse, storeIdempotentResponse } from '@/lib/api-response';",
     "import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';\nimport { getIdempotentResponse, storeIdempotentResponse } from '@/lib/api-middleware';"),
    ('src/app/api/v1/licenses/bulk-issue/route.ts',
     'storeIdempotentResponse(`bulk:${idempKey}`, result);',
     'storeIdempotentResponse(`bulk:${idempKey}`, 200, result);'),
    # fix getIdempotentResponse access — callers expecting the body
    ('src/app/api/v1/usage/report/route.ts',
     'const cached = getIdempotentResponse(`usage:${idempotencyKey}`);\n    if (cached) return apiSuccess(cached, { requestId });',
     'const cached = getIdempotentResponse(`usage:${idempotencyKey}`);\n    if (cached) return apiSuccess(cached.body, { requestId });'),
    ('src/app/api/v1/licenses/bulk-issue/route.ts',
     'const cached = getIdempotentResponse(`bulk:${idempKey}`);\n    if (cached) return apiSuccess(cached, { requestId });',
     'const cached = getIdempotentResponse(`bulk:${idempKey}`);\n    if (cached) return apiSuccess(cached.body, { requestId });'),
]

for path, old, new in fixes:
    if not os.path.exists(path):
        print(f'skip (not found): {path}')
        continue
    with open(path, 'r') as f:
        content = f.read()
    if old not in content:
        print(f'skip (pattern not in): {path}')
        continue
    new_content = content.replace(old, new)
    with open(path, 'w') as f:
        f.write(new_content)
    print(f'fixed: {path}')

# Fix z.record(z.unknown()) → z.record(z.string(), z.unknown())
print('\n--- z.record fixes ---')
count = 0
for root, dirs, files in os.walk('src/app/api/v1'):
    for f in files:
        if not f.endswith('.ts'):
            continue
        path = os.path.join(root, f)
        with open(path, 'r') as fp:
            content = fp.read()
        new_content = content.replace('z.record(z.unknown())', 'z.record(z.string(), z.unknown())')
        if new_content != content:
            with open(path, 'w') as fp:
                fp.write(new_content)
            print(f'fixed: {path}')
            count += 1
print(f'Total z.record fixes: {count}')
