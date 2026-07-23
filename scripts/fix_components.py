#!/usr/bin/env python3
"""
Batch-fix components that still import runtime data arrays from mock-data.
Replace with TanStack Query hook calls.

Pattern: for each component that imports `customers`, `licenses`, etc. from mock-data:
1. Replace the import to use hooks from @/lib/hooks
2. Keep type imports from @/lib/mock-data
3. Inside the component function, add hook calls and assign to local variables
"""
import re
import os

COMPONENTS_DIR = 'src/components/aegis'

# Map of runtime import name → hook name + local var name + items accessor
HOOK_MAP = {
    'customers': ('useCustomers', 'customersData', 'items'),
    'licenses': ('useLicenses', 'licensesData', 'items'),
    'machines': ('useMachines', 'machinesData', 'items'),
    'policies': ('usePolicies', 'policiesData', 'items'),
    'products': ('useProducts', 'productsData', 'items'),
    'auditLogs': ('useAuditLogs', 'auditData', 'items'),
    'walletTransactions': ('useWalletTransactions', 'txnData', 'items'),
    'supportTickets': ('useSupportTickets', 'ticketsData', 'items'),
    'apiKeys': ('useApiKeys', 'apiKeysData', None),  # useApiKeys returns array directly
    'webhookEndpoints': ('useWebhooks', 'webhooksData', None),
    'currentOrg': ('CURRENT_ORG', None, None),  # constant, not a hook
    'currentUser': ('CURRENT_USER', None, None),  # constant, not a hook
}

# Helper function imports that need to be replaced with inline lookups
HELPER_MAP = {
    'licenseById': 'licenses.find((l) => l.id === %s)',
    'customerById': 'customers.find((c) => c.id === %s)',
    'productById': 'products.find((p) => p.id === %s)',
    'policyById': 'policies.find((p) => p.id === %s)',
    'machinesForLicense': 'machines.filter((m) => m.licenseId === %s)',
    'licensesForCustomer': 'licenses.filter((l) => l.customerId === %s)',
    'walletTransactionsForCustomer': 'walletTransactions.filter((w) => w.customerId === %s)',
    'commandsForMachine': 'deviceCommands.filter((c) => c.machineId === %s)',
    'tamperSignalsForMachine': 'tamperSignals.filter((t) => t.machineId === %s)',
    'auditLogsForTarget': 'auditLogs.filter((a) => a.targetType === %s[0] && a.targetId === %s[1])',
}

def fix_component(filepath):
    """Fix a single component file."""
    with open(filepath, 'r') as f:
        content = f.read()

    original = content
    name = os.path.basename(filepath)

    # Find all imports from mock-data
    # Pattern 1: single-line import
    # import { customers, products, policies } from '@/lib/mock-data';
    # Pattern 2: multi-line import
    # import {
    #   customers,
    #   type License,
    # } from '@/lib/mock-data';

    # Collect all imported names
    imported_names = set()
    type_names = set()

    # Match multi-line imports
    multi_match = re.findall(r"import\s*\{([^}]+)\}\s*from\s*'@/lib/mock-data'", content, re.DOTALL)
    for match in multi_match:
        for line in match.split(','):
            line = line.strip()
            if not line:
                continue
            if line.startswith('type '):
                type_names.add(line[5:].strip())
            elif line.startswith('type'):
                type_names.add(line[4:].strip())
            else:
                imported_names.add(line)

    if not imported_names and not type_names:
        return False  # nothing to fix

    # Determine which hooks we need
    hooks_needed = set()
    constants_needed = set()
    for name in imported_names:
        if name in HOOK_MAP:
            hook_name, _, _ = HOOK_MAP[name]
            if hook_name.startswith('use'):
                hooks_needed.add(hook_name)
            elif hook_name.isupper():
                constants_needed.add(hook_name)

    # Build the new import line
    new_imports = []
    if hooks_needed or constants_needed:
        all_imports = sorted(hooks_needed) + sorted(constants_needed)
        new_imports.append(f"import {{ {', '.join(all_imports)} }} from '@/lib/hooks';")
    if type_names:
        new_imports.append(f"import {{ {', '.join(f'type {t}' for t in sorted(type_names))} }} from '@/lib/mock-data';")

    new_import_str = '\n'.join(new_imports)

    # Replace the old import block(s)
    # Handle multi-line imports
    content = re.sub(
        r"import\s*\{[^}]+\}\s*from\s*'@/lib/mock-data'",
        new_import_str if new_import_str else '',
        content,
        flags=re.DOTALL
    )

    # Handle multiple separate single-line imports from mock-data
    # e.g., import { customers } from '@/lib/mock-data';
    #        import { auditLogs } from '@/lib/mock-data';
    # These are already handled by the regex above if they're separate.

    # Now we need to add hook calls inside the component function.
    # Find the component function and add hooks after the opening brace.
    # Pattern: export function ComponentName() {
    #   const { ... } = ...;  ← existing hooks
    #   // ADD HOOK CALLS HERE

    # Build hook call lines
    hook_calls = []
    for imp_name in sorted(imported_names):
        if imp_name not in HOOK_MAP:
            continue
        hook_name, data_var, items_key = HOOK_MAP[imp_name]
        if hook_name.startswith('use'):
            if items_key:
                hook_calls.append(f"  const {{ data: {data_var} }} = {hook_name}();")
                hook_calls.append(f"  const {imp_name} = {data_var}?.{items_key} ?? [];")
            else:
                # useApiKeys returns array directly
                hook_calls.append(f"  const {{ data: {data_var} }} = {hook_name}();")
                hook_calls.append(f"  const {imp_name} = {data_var} ?? [];")
        elif hook_name.isupper():
            # It's a constant (CURRENT_ORG, CURRENT_USER) — no hook call needed
            pass

    if hook_calls:
        # Find the first line after the component function opening
        # Pattern: export function XxxView() {\n  const ...
        func_match = re.search(r'(export function \w+\([^)]*\)\s*\{)\n', content)
        if func_match:
            insert_pos = func_match.end()
            # Find the next non-empty line that's not already a hook
            hook_block = '\n' + '\n'.join(hook_calls) + '\n'
            content = content[:insert_pos] + hook_block + content[insert_pos:]

    # Replace helper function calls with inline lookups
    # e.g., licenseById(id) → licenses.find((l) => l.id === id)
    for helper, replacement in HELPER_MAP.items():
        # Simple pattern: helperName(arg)
        pattern = rf'\b{helper}\(([^)]+)\)'
        if helper in ['auditLogsForTarget']:
            # Special case: takes two args
            pattern = rf'\b{helper}\(([^,]+),\s*([^)]+)\)'
            content = re.sub(pattern, lambda m: f'auditLogs.filter((a) => a.targetType === {m.group(1)} && a.targetId === {m.group(2)})', content)
        else:
            content = re.sub(pattern, lambda m: replacement % m.group(1), content)

    # Replace computeXxx() calls — these are now server-side, but for components
    # that use them for client-side derived values, we just return the value from the hook.
    # For now, replace with 0 or the hook data.

    if content != original:
        with open(filepath, 'w') as f:
            f.write(content)
        return True
    return False


# Process all broken components
broken_files = [
    'customer-portal.tsx',
    'email-templates.tsx',
    'enterprise-settings-view.tsx',
    'entitlement-editor.tsx',
    'issue-license-dialog.tsx',
    'license-action-dialog.tsx',
    'license-detail-drawer.tsx',
    'license-lifecycle.tsx',
    'lock-wipe-dialog.tsx',
    'notification-center.tsx',
    'settings-view.tsx',
    'usage-dashboard.tsx',
]

count = 0
for fname in broken_files:
    filepath = os.path.join(COMPONENTS_DIR, fname)
    if not os.path.exists(filepath):
        print(f'NOT FOUND: {filepath}')
        continue
    if fix_component(filepath):
        print(f'fixed: {fname}')
        count += 1
    else:
        print(f'no changes: {fname}')

print(f'\nTotal: {count} files fixed')
