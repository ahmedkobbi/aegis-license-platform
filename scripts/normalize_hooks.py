#!/usr/bin/env python3
"""Normalize list hooks to return { items, meta } instead of raw json."""
import re

path = 'src/lib/hooks.ts'
with open(path) as f:
    content = f.read()

# For each hook that returns res.json(), we need to know what key the data lives under.
# Rather than parse every hook, we'll do targeted replacements for the list hooks.

# Pattern: list hooks end with "return res.json();\n    },\n    staleTime: 30_000,"
# Replace with extracting items + meta. We need to know the items key per hook.

# Let's do targeted replacements based on the endpoint URL in each hook.

replacements = [
    # useMachines — /api/v1/machines → json.data.machines
    {
        'url': "/api/v1/machines?${qs}",
        'old': "      return res.json();\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Customers",
        'new': "      const json = await res.json();\n      return { items: json.data?.machines ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 20 } };\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Customers",
    },
    # useCustomers — /api/v1/customers → json.data.customers
    {
        'url': "/api/v1/customers?${qs}",
        'old': "      return res.json();\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Audit Log",
        'new': "      const json = await res.json();\n      return { items: json.data?.customers ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 20 } };\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Audit Log",
    },
    # useAuditLogs — /api/v1/audit → json.data.logs
    {
        'url': "/api/v1/audit?${qs}",
        'old': "      return res.json();\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Overview",
        'new': "      const json = await res.json();\n      return { items: json.data?.logs ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 50 } };\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Overview",
    },
    # useSupportTickets — /api/v1/support/tickets → json.data.tickets
    {
        'url': "/api/v1/support/tickets?${qs}",
        'old': "      return res.json();\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Wallet balance",
        'new': "      const json = await res.json();\n      return { items: json.data?.tickets ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 50 } };\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Wallet balance",
    },
    # useWalletTransactions — /api/v1/wallet/transactions → json.data.transactions
    {
        'url': "/api/v1/wallet/transactions?${qs}",
        'old': "      return res.json();\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Products",
        'new': "      const json = await res.json();\n      return { items: json.data?.transactions ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 50 } };\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Products",
    },
    # useProducts — /api/v1/products → json.data.products
    {
        'url': "/api/v1/products?${qs}",
        'old': "      return res.json();\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Policies",
        'new': "      const json = await res.json();\n      return { items: json.data?.products ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 50 } };\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Policies",
    },
    # usePolicies — /api/v1/policies → json.data.policies
    {
        'url': "/api/v1/policies?${qs}",
        'old': "      return res.json();\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Activate license (mutation)",
        'new': "      const json = await res.json();\n      return { items: json.data?.policies ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 50 } };\n    },\n    staleTime: 30_000,\n  });\n}\n\n// ── Activate license (mutation)",
    },
]

count = 0
for r in replacements:
    if r['old'] in content:
        content = content.replace(r['old'], r['new'])
        print(f"fixed: {r['url']}")
        count += 1
    else:
        print(f"NOT FOUND: {r['url']}")

with open(path, 'w') as f:
    f.write(content)
print(f"\nTotal: {count} hooks normalized")
