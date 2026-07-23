#!/usr/bin/env python3
"""Fix apiSuccess meta signature across all route files."""
import os
import re

ROOT = 'src/app/api/v1'
OLD = '{ requestId, meta: { total, page, pageSize: limit } }'
NEW = '{ requestId, total, page, pageSize: limit }'

OLD2 = '{ requestId, meta: { total: rollups.length } }'
NEW2 = '{ requestId, total: rollups.length }'

count = 0
for root, dirs, files in os.walk(ROOT):
    for f in files:
        if not f.endswith('.ts'):
            continue
        path = os.path.join(root, f)
        with open(path, 'r') as fp:
            content = fp.read()
        new_content = content.replace(OLD, NEW).replace(OLD2, NEW2)
        if new_content != content:
            with open(path, 'w') as fp:
                fp.write(new_content)
            print(f'fixed: {path}')
            count += 1
print(f'\nTotal: {count} files fixed')
