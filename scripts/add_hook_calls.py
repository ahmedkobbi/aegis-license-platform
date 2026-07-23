#!/usr/bin/env python3
"""
Add hook calls inside each broken component function.
Each component needs specific local variables derived from hooks.
"""
import re
import os

# For each file, specify:
# 1. The component function name to find
# 2. The hook call lines to insert after the function opening
# 3. Any cleanup (e.g., removing double semicolons)

FIXES = {
    'issue-license-dialog.tsx': {
        'func_pattern': r'(export function IssueLicenseDialog\(\{[^}]*\}: \{[^}]*\}\) \{)',
        'hooks': [
            "  const { data: customersData } = useCustomers();",
            "  const customers = customersData?.items ?? [];",
            "  const { data: productsData } = useProducts();",
            "  const products = productsData?.items ?? [];",
            "  const { data: policiesData } = usePolicies();",
            "  const policies = policiesData?.items ?? [];",
        ],
    },
    'license-action-dialog.tsx': {
        'func_pattern': r'(export function LicenseActionDialog\(\{[^}]*\}: \{[^}]*\}\) \{)',
        'hooks': [
            "  const { data: customersData } = useCustomers();",
            "  const customers = customersData?.items ?? [];",
            "  const { data: productsData } = useProducts();",
            "  const products = productsData?.items ?? [];",
            "  const { data: policiesData } = usePolicies();",
            "  const policies = policiesData?.items ?? [];",
            "  const { data: licensesData } = useLicenses();",
            "  const licenses = licensesData?.items ?? [];",
        ],
    },
    'license-detail-drawer.tsx': {
        'func_pattern': r'(export function LicenseDetailDrawer\(\{[^}]*\}: \{[^}]*\}\) \{)',
        'hooks': [
            "  const { data: licensesData } = useLicenses();",
            "  const licenses = licensesData?.items ?? [];",
            "  const { data: customersData } = useCustomers();",
            "  const customers = customersData?.items ?? [];",
            "  const { data: productsData } = useProducts();",
            "  const products = productsData?.items ?? [];",
            "  const { data: policiesData } = usePolicies();",
            "  const policies = policiesData?.items ?? [];",
            "  const { data: machinesData } = useMachines();",
            "  const machines = machinesData?.items ?? [];",
            "  const { data: auditData } = useAuditLogs();",
            "  const auditLogs = auditData?.items ?? [];",
        ],
    },
    'customer-portal.tsx': {
        'func_pattern': r'(export function CustomerPortal\(\{[^}]*\}: \{[^}]*\}\) \{)',
        'hooks': [
            "  const { data: customersData } = useCustomers();",
            "  const customers = customersData?.items ?? [];",
            "  const { data: licensesData } = useLicenses();",
            "  const licenses = licensesData?.items ?? [];",
            "  const { data: machinesData } = useMachines();",
            "  const machines = machinesData?.items ?? [];",
            "  const { data: txnData } = useWalletTransactions();",
            "  const walletTransactions = txnData?.items ?? [];",
            "  const { data: productsData } = useProducts();",
            "  const products = productsData?.items ?? [];",
            "  const { data: policiesData } = usePolicies();",
            "  const policies = policiesData?.items ?? [];",
            "  const { data: ticketsData } = useSupportTickets();",
            "  const supportTickets = ticketsData?.items ?? [];",
        ],
    },
    'email-templates.tsx': {
        'func_pattern': r'(export function EmailTemplatesPanel\(\) \{)',
        'hooks': [
            "  const { data: customersData } = useCustomers();",
            "  const customers = customersData?.items ?? [];",
            "  const { data: licensesData } = useLicenses();",
            "  const licenses = licensesData?.items ?? [];",
            "  const { data: machinesData } = useMachines();",
            "  const machines = machinesData?.items ?? [];",
        ],
    },
    'enterprise-settings-view.tsx': {
        'func_pattern': r'(export function EnterpriseSettingsView\(\) \{)',
        'hooks': [
            "  const { data: ticketsData } = useSupportTickets();",
            "  const supportTickets = ticketsData?.items ?? [];",
        ],
    },
    'entitlement-editor.tsx': {
        'func_pattern': r'(export function EntitlementEditor\(\) \{)',
        'hooks': [
            "  const { data: customersData } = useCustomers();",
            "  const customers = customersData?.items ?? [];",
            "  const { data: licensesData } = useLicenses();",
            "  const licenses = licensesData?.items ?? [];",
            "  const { data: policiesData } = usePolicies();",
            "  const policies = policiesData?.items ?? [];",
            "  const { data: productsData } = useProducts();",
            "  const products = productsData?.items ?? [];",
        ],
    },
    'license-lifecycle.tsx': {
        'func_pattern': r'(export function LicenseLifecycle\(\) \{)',
        'hooks': [
            "  const { data: licensesData } = useLicenses();",
            "  const licenses = licensesData?.items ?? [];",
            "  const { data: auditData } = useAuditLogs();",
            "  const auditLogs = auditData?.items ?? [];",
        ],
    },
    'lock-wipe-dialog.tsx': {
        'func_pattern': r'(export function LockWipeDialog\(\{[^}]*\}: \{[^}]*\}\) \{)',
        'hooks': [
            "  const { data: machinesData } = useMachines();",
            "  const machines = machinesData?.items ?? [];",
        ],
    },
    'notification-center.tsx': {
        'func_pattern': r'(export function NotificationCenter\(\) \{)',
        'hooks': [
            "  const { data: machinesData } = useMachines();",
            "  const machines = machinesData?.items ?? [];",
            "  const { data: auditData } = useAuditLogs();",
            "  const auditLogs = auditData?.items ?? [];",
            "  const { data: anomalyData } = useAnomalies();",
            "  const tamperSignals = anomalyData?.anomalies ?? [];",
        ],
    },
    'settings-view.tsx': {
        'func_pattern': r'(export function SettingsView\(\) \{)',
        'hooks': [
            "  const { data: policiesData } = usePolicies();",
            "  const policies = policiesData?.items ?? [];",
            "  const { data: apiKeysData } = useApiKeys();",
            "  const apiKeys = apiKeysData ?? [];",
            "  const { data: webhooksData } = useWebhooks();",
            "  const webhookEndpoints = webhooksData ?? [];",
            "  const { data: productsData } = useProducts();",
            "  const products = productsData?.items ?? [];",
        ],
    },
    'usage-dashboard.tsx': {
        'func_pattern': r'(export function UsageDashboard\(\) \{)',
        'hooks': [
            "  const { data: customersData } = useCustomers();",
            "  const customers = customersData?.items ?? [];",
        ],
    },
}

count = 0
for fname, fix in FIXES.items():
    filepath = os.path.join('src/components/aegis', fname)
    if not os.path.exists(filepath):
        print(f'NOT FOUND: {filepath}')
        continue

    with open(filepath, 'r') as f:
        content = f.read()

    # Fix double semicolons from the previous script
    content = content.replace(";;", ";")

    # Check if hooks are already inserted (idempotency)
    if 'const customers = customersData' in content and fname != 'settings-view.tsx':
        print(f'already fixed: {fname}')
        continue

    # Find the function and insert hooks after its opening brace
    pattern = fix['func_pattern']
    match = re.search(pattern, content)
    if not match:
        print(f'FUNC NOT FOUND: {fname}')
        continue

    insert_pos = match.end()
    hook_block = '\n' + '\n'.join(fix['hooks']) + '\n'
    content = content[:insert_pos] + hook_block + content[insert_pos:]

    with open(filepath, 'w') as f:
        f.write(content)
    print(f'fixed: {fname}')
    count += 1

print(f'\nTotal: {count} files fixed')
