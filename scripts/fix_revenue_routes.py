#!/usr/bin/env python3
"""Fix all revenue routes to use the correct async function names."""
import os

FIXES = {
    'src/app/api/v1/revenue/churn/route.ts': {
        'old': "import { computeChurnPredictions } from '@/lib/health-score';",
        'new': "import { predictChurn } from '@/lib/health-score';\nimport { computeChurn } from '@/lib/revenue-intelligence';",
    },
    'src/app/api/v1/revenue/health/route.ts': {
        'old': "import { computeHealthScores, computeChurnPredictions } from '@/lib/health-score';",
        'new': "import { computeHealthScore, predictChurn } from '@/lib/health-score';\nimport { db } from '@/lib/db';",
    },
    'src/app/api/v1/revenue/nrr/route.ts': {
        'old': "import { computeNrr, computeGrr } from '@/lib/revenue-intelligence';",
        'new': "import { computeNrr } from '@/lib/revenue-intelligence';",
    },
    'src/app/api/v1/revenue/segments/route.ts': {
        'old': "import { computeRevenueBySegment } from '@/lib/revenue-intelligence';",
        'new': "import { computeRevenueSegments } from '@/lib/revenue-intelligence';",
    },
    'src/app/api/v1/revenue/waterfall/route.ts': {
        'old': "import { computeMonthlyMrrBreakdown } from '@/lib/revenue-intelligence';",
        'new': "import { computeRevenueWaterfall } from '@/lib/revenue-intelligence';",
    },
}

for path, fix in FIXES.items():
    if not os.path.exists(path):
        continue
    with open(path) as f:
        content = f.read()
    content = content.replace(fix['old'], fix['new'])
    with open(path, 'w') as f:
        f.write(content)
    print(f'fixed: {path}')
