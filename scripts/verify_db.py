#!/usr/bin/env python3
"""Query the SQLite DB to verify persistence."""
import sqlite3
import os

db_path = '/home/z/my-project/db/custom.db'
if not os.path.exists(db_path):
    print(f'DB not found at {db_path}')
    exit(1)

conn = sqlite3.connect(db_path)
conn.row_factory = sqlite3.Row
cur = conn.cursor()

print('=== Counts ===')
for table in ['Organization', 'User', 'Product', 'Policy', 'Customer', 'License', 'Machine', 'DeviceCommand', 'TamperSignal', 'Wallet', 'WalletTransaction', 'SupportTicket', 'ApiKey', 'WebhookEndpoint', 'AuditLog', 'FeatureFlag', 'UsageEvent']:
    try:
        cur.execute(f'SELECT COUNT(*) FROM "{table}"')
        n = cur.fetchone()[0]
        print(f'  {table:25} {n}')
    except sqlite3.OperationalError as e:
        print(f'  {table:25} (table missing)')

print('\n=== Recently created (proof mutations persisted) ===')
print('-- Test customer created via POST:')
cur.execute("SELECT id, email, name, plan, country, countryFlag FROM Customer WHERE email = 'test@example.com'")
for row in cur.fetchall():
    print(f'  {dict(row)}')

print('-- License created via POST (key starts with AEGIS-RVA6):')
cur.execute("SELECT id, key, status, customerId, issuedAt FROM License WHERE key LIKE 'AEGIS-RVA6-%'")
for row in cur.fetchall():
    print(f'  {dict(row)}')

print('-- Audit log for the license issue:')
cur.execute("SELECT id, actorName, action, targetType, targetLabel, createdAt FROM AuditLog WHERE action = 'license.issue' ORDER BY createdAt DESC LIMIT 3")
for row in cur.fetchall():
    print(f'  {dict(row)}')

conn.close()
