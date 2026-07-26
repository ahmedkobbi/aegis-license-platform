/**
 * Aegis i18n catalog — five launch locales.
 *
 * Per Section 8.13 of the master spec:
 *   - en, fr, ar (Modern Standard Arabic, full RTL), ru, zh-Hans
 *   - ICU-style pluralization (six forms for Arabic, three for Russian)
 *   - One vocabulary shared with nestjs-i18n on the backend
 *
 * Strings are intentionally concrete — no raw `some.key.name` should ever leak
 * into the rendered UI. Every string the admin dashboard ships is defined here.
 */

export const LOCALES = ['en', 'fr', 'ar', 'ru', 'zh-Hans'] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_LABELS: Record<Locale, string> = {
  en: 'English',
  fr: 'Français',
  ar: 'العربية',
  ru: 'Русский',
  'zh-Hans': '简体中文',
};

export const LOCALE_FLAGS: Record<Locale, string> = {
  en: '🇬🇧',
  fr: '🇫🇷',
  ar: '🇸🇦',
  ru: '🇷🇺',
  'zh-Hans': '🇨🇳',
};

/** Pluralizable string — `other` is always required as fallback. */
export type PluralString = Partial<Record<PluralForm, string>> & { other: string };
type PluralForm = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';

export type TranslationValue = string | PluralString;
export type TranslationCatalog = Record<string, TranslationValue>;

// ----- Catalog keys (shared type for t() / tn() callers) -----
export type TranslationKey =
  | 'app.name'
  | 'app.tagline'
  | 'nav.dashboard'
  | 'nav.licenses'
  | 'nav.customers'
  | 'nav.machines'
  | 'nav.audit'
  | 'nav.wallet'
  | 'nav.support'
  | 'nav.settings'
  | 'nav.group.overview'
  | 'nav.group.commerce'
  | 'nav.group.security'
  | 'nav.group.system'
  | 'theme.toggle'
  | 'theme.light'
  | 'theme.dark'
  | 'theme.system'
  | 'locale.switch'
  | 'login.title'
  | 'login.subtitle'
  | 'login.email'
  | 'login.password'
  | 'login.continue'
  | 'login.passkey'
  | 'login.passkey.subtitle'
  | 'login.totp'
  | 'login.totp.subtitle'
  | 'login.totp.placeholder'
  | 'login.backup'
  | 'login.divider.or'
  | 'login.remember'
  | 'login.forgot'
  | 'login.demo'
  | 'login.secure'
  | 'login.feature.passkey'
  | 'login.feature.passkey.desc'
  | 'login.feature.totp'
  | 'login.feature.totp.desc'
  | 'login.feature.device'
  | 'login.feature.device.desc'
  | 'login.feature.kms'
  | 'login.feature.kms.desc'
  | 'common.search'
  | 'common.filter'
  | 'common.actions'
  | 'common.status'
  | 'common.created'
  | 'common.updated'
  | 'common.expires'
  | 'common.customer'
  | 'common.product'
  | 'common.policy'
  | 'common.issued'
  | 'common.cancel'
  | 'common.confirm'
  | 'common.save'
  | 'common.close'
  | 'common.export'
  | 'common.refresh'
  | 'common.copy'
  | 'common.copied'
  | 'common.next'
  | 'common.previous'
  | 'common.of'
  | 'common.results'
  | 'common.all'
  | 'common.none'
  | 'common.yes'
  | 'common.no'
  | 'common.enable'
  | 'common.disable'
  | 'common.delete'
  | 'common.view'
  | 'common.edit'
  | 'common.detail'
  | 'common.loadMore'
  | 'common.loading'
  | 'common.empty'
  | 'common.id'
  | 'common.key'
  | 'common.type'
  | 'common.plan'
  | 'common.balance'
  | 'common.amount'
  | 'common.currency'
  | 'common.date'
  | 'common.actor'
  | 'common.action'
  | 'common.target'
  | 'common.reason'
  | 'common.riskScore'
  | 'common.machine'
  | 'common.fingerprint'
  | 'common.os'
  | 'common.version'
  | 'common.lastSeen'
  | 'common.activated'
  | 'common.deactivated'
  | 'common.heartbeat'
  | 'common.grace'
  | 'common.entitlements'
  | 'common.features'
  | 'common.seats'
  | 'common.duration'
  | 'common.maxActivations'
  | 'status.active'
  | 'status.pending'
  | 'status.trial'
  | 'status.expired'
  | 'status.suspended'
  | 'status.revoked'
  | 'status.banned'
  | 'status.normal'
  | 'status.warned'
  | 'status.locked'
  | 'status.wiped'
  | 'status.confirmed'
  | 'status.failed'
  | 'status.delivered'
  | 'status.acknowledged'
  | 'status.open'
  | 'status.resolved'
  | 'status.escalated'
  | 'overview.title'
  | 'overview.subtitle'
  | 'overview.kpi.activeLicenses'
  | 'overview.kpi.mrr'
  | 'overview.kpi.machines'
  | 'overview.kpi.wallet'
  | 'overview.kpi.delta.week'
  | 'overview.kpi.delta.month'
  | 'overview.kpi.vsLastPeriod'
  | 'overview.chart.mrr'
  | 'overview.chart.mrr.subtitle'
  | 'overview.chart.activations'
  | 'overview.chart.activations.subtitle'
  | 'overview.chart.geo'
  | 'overview.chart.geo.subtitle'
  | 'overview.chart.tamper'
  | 'overview.chart.tamper.subtitle'
  | 'overview.activity.title'
  | 'overview.activity.subtitle'
  | 'overview.alerts.title'
  | 'overview.alerts.subtitle'
  | 'overview.alerts.empty'
  | 'overview.widgetGrid.hint'
  | 'overview.widgetGrid.reset'
  | 'licenses.title'
  | 'licenses.subtitle'
  | 'licenses.issue'
  | 'licenses.searchPlaceholder'
  | 'licenses.filter.status'
  | 'licenses.filter.policy'
  | 'licenses.bulk.revoke'
  | 'licenses.bulk.extend'
  | 'licenses.bulk.export'
  | 'licenses.col.key'
  | 'licenses.col.customer'
  | 'licenses.col.product'
  | 'licenses.col.status'
  | 'licenses.col.issuedAt'
  | 'licenses.col.expiresAt'
  | 'licenses.col.machines'
  | 'licenses.col.actions'
  | 'licenses.detail.title'
  | 'licenses.detail.subtitle'
  | 'licenses.detail.certificate'
  | 'licenses.detail.certificate.subtitle'
  | 'licenses.detail.copyCert'
  | 'licenses.detail.verify'
  | 'licenses.detail.verified'
  | 'licenses.detail.verifyFailed'
  | 'licenses.detail.machineList'
  | 'licenses.detail.auditTrail'
  | 'licenses.detail.actions.revoke'
  | 'licenses.detail.actions.suspend'
  | 'licenses.detail.actions.extend'
  | 'licenses.detail.actions.transfer'
  | 'licenses.detail.actions.refund'
  | 'licenses.issueDialog.title'
  | 'licenses.issueDialog.subtitle'
  | 'licenses.issueDialog.customer'
  | 'licenses.issueDialog.product'
  | 'licenses.issueDialog.policy'
  | 'licenses.issueDialog.duration'
  | 'licenses.issueDialog.seats'
  | 'licenses.issueDialog.entitlements'
  | 'licenses.issueDialog.success'
  | 'licenses.extendDialog.title'
  | 'licenses.extendDialog.days'
  | 'licenses.revokeDialog.title'
  | 'licenses.revokeDialog.reason'
  | 'licenses.revokeDialog.confirm'
  | 'licenses.revokeDialog.warning'
  | 'licenses.count'
  | 'customers.title'
  | 'customers.subtitle'
  | 'customers.col.email'
  | 'customers.col.name'
  | 'customers.col.plan'
  | 'customers.col.licenses'
  | 'customers.col.wallet'
  | 'customers.col.created'
  | 'customers.detail.wallet'
  | 'customers.detail.licenses'
  | 'customers.detail.transactions'
  | 'customers.detail.impersonate'
  | 'customers.detail.impersonate.warning'
  | 'customers.count'
  | 'machines.title'
  | 'machines.subtitle'
  | 'machines.col.fingerprint'
  | 'machines.col.machine'
  | 'machines.col.os'
  | 'machines.col.lastSeen'
  | 'machines.col.lockState'
  | 'machines.col.actions'
  | 'machines.detail.title'
  | 'machines.detail.commands'
  | 'machines.detail.tamperSignals'
  | 'machines.detail.commandHistory'
  | 'machines.lock.title'
  | 'machines.lock.subtitle'
  | 'machines.lock.reason'
  | 'machines.lock.confirm'
  | 'machines.wipe.title'
  | 'machines.wipe.subtitle'
  | 'machines.wipe.warning'
  | 'machines.wipe.reason'
  | 'machines.wipe.dualControl'
  | 'machines.wipe.confirm'
  | 'machines.unlock'
  | 'machines.forceHeartbeat'
  | 'machines.escalation.flag'
  | 'machines.escalation.warn'
  | 'machines.escalation.lock'
  | 'machines.escalation.wipe'
  | 'machines.escalation.ladder'
  | 'machines.count'
  | 'audit.title'
  | 'audit.subtitle'
  | 'audit.col.time'
  | 'audit.col.actor'
  | 'audit.col.action'
  | 'audit.col.target'
  | 'audit.col.reason'
  | 'audit.filter.actor'
  | 'audit.filter.action'
  | 'audit.filter.dateRange'
  | 'audit.export'
  | 'audit.immutable'
  | 'audit.immutable.desc'
  | 'profile.title'
  | 'profile.tab.profile'
  | 'profile.tab.security'
  | 'profile.tab.activity'
  | 'profile.header.title'
  | 'profile.info.title'
  | 'profile.info.subtitle'
  | 'profile.info.name'
  | 'profile.info.name.hint'
  | 'profile.info.email'
  | 'profile.info.email.readonly'
  | 'profile.info.email.editable'
  | 'profile.info.email.reverification'
  | 'profile.info.email.readonly.hint'
  | 'profile.info.email.editable.hint'
  | 'profile.info.save'
  | 'profile.info.reset'
  | 'profile.info.saving'
  | 'profile.security.title'
  | 'profile.security.subtitle'
  | 'profile.security.current'
  | 'profile.security.new'
  | 'profile.security.confirm'
  | 'profile.security.rules.length'
  | 'profile.security.rules.differs'
  | 'profile.security.rules.matches'
  | 'profile.security.ratelimit'
  | 'profile.security.change'
  | 'profile.security.changing'
  | 'profile.activity.title'
  | 'profile.activity.subtitle'
  | 'profile.activity.created'
  | 'profile.activity.updated'
  | 'profile.activity.verification'
  | 'profile.activity.mfa'
  | 'profile.activity.role'
  | 'profile.activity.verified'
  | 'profile.activity.pending'
  | 'profile.activity.enabled'
  | 'profile.activity.disabled'
  | 'profile.callout.title'
  | 'profile.callout.body'
  | 'portal.tab.profile'
  | 'portal.actions.title'
  | 'portal.actions.email'
  | 'portal.actions.email.hint'
  | 'portal.actions.email.change'
  | 'portal.actions.password'
  | 'portal.actions.password.hint'
  | 'portal.actions.password.reset'
  | 'login.customer.demo'
  | 'login.customer.demo.hint'
  | 'webhook.delivery.delivered'
  | 'webhook.delivery.retrying'
  | 'webhook.delivery.dead'
  | 'webhook.delivery.replay'
  | 'webhook.delivery.refresh'
  | 'webhook.delivery.empty'
  | 'webhook.delivery.loading'
  | 'wallet.title'
  | 'wallet.subtitle'
  | 'wallet.balance'
  | 'wallet.addFunds'
  | 'wallet.deposit'
  | 'wallet.deposit.method.stripe'
  | 'wallet.deposit.method.nowpayments'
  | 'wallet.deposit.coin'
  | 'wallet.deposit.amount'
  | 'wallet.deposit.address'
  | 'wallet.deposit.scan'
  | 'wallet.deposit.confirmed'
  | 'wallet.deposit.pending'
  | 'wallet.deposit.failed'
  | 'wallet.transactions'
  | 'wallet.transactions.subtitle'
  | 'wallet.col.time'
  | 'wallet.col.type'
  | 'wallet.col.amount'
  | 'wallet.col.provider'
  | 'wallet.col.status'
  | 'wallet.col.reference'
  | 'wallet.type.deposit'
  | 'wallet.type.withdrawal'
  | 'wallet.type.adjustment'
  | 'wallet.type.refund'
  | 'wallet.provider.stripe'
  | 'wallet.provider.nowpayments'
  | 'wallet.export'
  | 'wallet.ledger.note'
  | 'wallet.ledger.note.desc'
  | 'support.title'
  | 'support.subtitle'
  | 'support.col.id'
  | 'support.col.subject'
  | 'support.col.customer'
  | 'support.col.status'
  | 'support.col.priority'
  | 'support.col.updated'
  | 'support.new'
  | 'support.reply'
  | 'support.escalate'
  | 'support.resolve'
  | 'support.count'
  | 'settings.title'
  | 'settings.subtitle'
  | 'settings.tab.organization'
  | 'settings.tab.policies'
  | 'settings.tab.apiKeys'
  | 'settings.tab.webhooks'
  | 'settings.tab.security'
  | 'settings.tab.i18n'
  | 'settings.org.name'
  | 'settings.org.slug'
  | 'settings.org.plan'
  | 'settings.policies.title'
  | 'settings.policies.create'
  | 'settings.policies.col.name'
  | 'settings.policies.col.type'
  | 'settings.policies.col.duration'
  | 'settings.policies.col.seats'
  | 'settings.policies.col.heartbeat'
  | 'settings.policies.col.grace'
  | 'settings.apiKeys.title'
  | 'settings.apiKeys.create'
  | 'settings.apiKeys.warning'
  | 'settings.apiKeys.col.name'
  | 'settings.apiKeys.col.prefix'
  | 'settings.apiKeys.col.scopes'
  | 'settings.apiKeys.col.lastUsed'
  | 'settings.apiKeys.col.created'
  | 'settings.apiKeys.col.actions'
  | 'settings.apiKeys.rotate'
  | 'settings.apiKeys.revoke'
  | 'settings.webhooks.title'
  | 'settings.webhooks.create'
  | 'settings.webhooks.col.url'
  | 'settings.webhooks.col.events'
  | 'settings.webhooks.col.status'
  | 'settings.webhooks.col.secret'
  | 'settings.security.passkey'
  | 'settings.security.totp'
  | 'settings.security.backup'
  | 'settings.security.passkey.desc'
  | 'settings.security.totp.desc'
  | 'settings.security.backup.desc'
  | 'settings.security.enroll'
  | 'settings.security.recovery'
  | 'settings.i18n.title'
  | 'settings.i18n.subtitle'
  | 'settings.i18n.active'
  | 'settings.i18n.preview'
  | 'settings.i18n.rtl'
  | 'settings.i18n.rtl.desc'
  | 'common.duration.days'
  | 'common.duration.hours'
  | 'common.duration.minutes'
  | 'common.duration.forever'
  | 'common.since'
  | 'common.ago'
  | 'common.justNow'
  | 'common.minutes'
  | 'common.hours'
  | 'common.days'
  | 'common.weeks'
  | 'common.months';

// ------------------------------------------------------------------
// English (base catalog — every key MUST exist here)
// ------------------------------------------------------------------
const en: TranslationCatalog = {
  'app.name': 'Aegis',
  'app.tagline': 'Licensing, Entitlement & Authentication',
  'nav.dashboard': 'Dashboard',
  'nav.licenses': 'Licenses',
  'nav.customers': 'Customers',
  'nav.machines': 'Machines',
  'nav.audit': 'Audit Log',
  'nav.wallet': 'Wallet & Billing',
  'nav.support': 'Support',
  'nav.settings': 'Settings',
  'nav.group.overview': 'Overview',
  'nav.group.commerce': 'Commerce',
  'nav.group.security': 'Security',
  'nav.group.system': 'System',
  'theme.toggle': 'Toggle theme',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
  'theme.system': 'System',
  'locale.switch': 'Switch language',
  'login.title': 'Sign in to Aegis',
  'login.subtitle': 'Use a passkey for the fastest, phishing-resistant sign-in.',
  'login.email': 'Email',
  'login.password': 'Password',
  'login.continue': 'Continue',
  'login.passkey': 'Continue with passkey',
  'login.passkey.subtitle': 'Face ID, Touch ID, Windows Hello, or a FIDO2 security key.',
  'login.totp': 'Use a 6-digit code',
  'login.totp.subtitle': 'From your authenticator app (Google Authenticator, 1Password, etc.).',
  'login.totp.placeholder': '000000',
  'login.backup': 'Use a backup code',
  'login.divider.or': 'or',
  'login.remember': 'Trust this device for 30 days',
  'login.forgot': 'Forgot password?',
  'login.demo': 'Demo build — any email + password signs you in',
  'login.secure': 'AAL2 required for Admin / Owner',
  'login.feature.passkey': 'Passkey-first',
  'login.feature.passkey.desc': 'WebAuthn / FIDO2 with conditional UI autofill',
  'login.feature.totp': 'TOTP fallback',
  'login.feature.totp.desc': 'RFC 6238 with 10 single-use backup codes',
  'login.feature.device': 'Device Grant',
  'login.feature.device.desc': 'OAuth 2.0 RFC 8628 for desktop apps',
  'login.feature.kms': 'KMS-backed signing',
  'login.feature.kms.desc': 'Ed25519 keys isolated in a dedicated module',
  'common.search': 'Search',
  'common.filter': 'Filter',
  'common.actions': 'Actions',
  'common.status': 'Status',
  'common.created': 'Created',
  'common.updated': 'Updated',
  'common.expires': 'Expires',
  'common.customer': 'Customer',
  'common.product': 'Product',
  'common.policy': 'Policy',
  'common.issued': 'Issued',
  'common.cancel': 'Cancel',
  'common.confirm': 'Confirm',
  'common.save': 'Save',
  'common.close': 'Close',
  'common.export': 'Export',
  'common.refresh': 'Refresh',
  'common.copy': 'Copy',
  'common.copied': 'Copied',
  'common.next': 'Next',
  'common.previous': 'Previous',
  'common.of': 'of',
  'common.results': 'results',
  'common.all': 'All',
  'common.none': 'None',
  'common.yes': 'Yes',
  'common.no': 'No',
  'common.enable': 'Enable',
  'common.disable': 'Disable',
  'common.delete': 'Delete',
  'common.view': 'View',
  'common.edit': 'Edit',
  'common.detail': 'Details',
  'common.loadMore': 'Load more',
  'common.loading': 'Loading…',
  'common.empty': 'Nothing here yet',
  'common.id': 'ID',
  'common.key': 'Key',
  'common.type': 'Type',
  'common.plan': 'Plan',
  'common.balance': 'Balance',
  'common.amount': 'Amount',
  'common.currency': 'Currency',
  'common.date': 'Date',
  'common.actor': 'Actor',
  'common.action': 'Action',
  'common.target': 'Target',
  'common.reason': 'Reason',
  'common.riskScore': 'Risk score',
  'common.machine': 'Machine',
  'common.fingerprint': 'Fingerprint',
  'common.os': 'OS',
  'common.version': 'Version',
  'common.lastSeen': 'Last seen',
  'common.activated': 'Activated',
  'common.deactivated': 'Deactivated',
  'common.heartbeat': 'Heartbeat',
  'common.grace': 'Grace period',
  'common.entitlements': 'Entitlements',
  'common.features': 'Features',
  'common.seats': 'Seats',
  'common.duration': 'Duration',
  'common.maxActivations': 'Max activations',
  'status.active': 'Active',
  'status.pending': 'Pending',
  'status.trial': 'Trial',
  'status.expired': 'Expired',
  'status.suspended': 'Suspended',
  'status.revoked': 'Revoked',
  'status.banned': 'Banned',
  'status.normal': 'Normal',
  'status.warned': 'Warned',
  'status.locked': 'Locked',
  'status.wiped': 'Wiped',
  'status.confirmed': 'Confirmed',
  'status.failed': 'Failed',
  'status.delivered': 'Delivered',
  'status.acknowledged': 'Acknowledged',
  'status.open': 'Open',
  'status.resolved': 'Resolved',
  'status.escalated': 'Escalated',
  'overview.title': 'Overview',
  'overview.subtitle': 'Live snapshot of your licensing estate',
  'overview.kpi.activeLicenses': 'Active licenses',
  'overview.kpi.mrr': 'Monthly recurring revenue',
  'overview.kpi.machines': 'Activated machines',
  'overview.kpi.wallet': 'Wallet balances (custodied)',
  'overview.kpi.delta.week': 'vs last week',
  'overview.kpi.delta.month': 'vs last month',
  'overview.kpi.vsLastPeriod': 'vs last period',
  'overview.chart.mrr': 'MRR trend',
  'overview.chart.mrr.subtitle': 'Net of churn and expansions (Stripe)',
  'overview.chart.activations': 'Activations',
  'overview.chart.activations.subtitle': 'Daily new machine activations (last 30 days)',
  'overview.chart.geo': 'Geographic distribution',
  'overview.chart.geo.subtitle': 'Activated machines by country',
  'overview.chart.tamper': 'Tamper signals',
  'overview.chart.tamper.subtitle': 'Last 14 days — risk-scored signals per machine',
  'overview.activity.title': 'Recent activity',
  'overview.activity.subtitle': 'Audit-log highlights across the org',
  'overview.alerts.title': 'Security alerts',
  'overview.alerts.subtitle': 'Tamper signals and high-risk events',
  'overview.alerts.empty': 'No active alerts — everything looks clean.',
  'overview.widgetGrid.hint': 'Drag handles to resize. Layout is saved per user.',
  'overview.widgetGrid.reset': 'Reset layout',
  'licenses.title': 'Licenses',
  'licenses.subtitle': 'Issued license keys, state machine, and signed certificates',
  'licenses.issue': 'Issue license',
  'licenses.searchPlaceholder': 'Search by key, customer, or product…',
  'licenses.filter.status': 'Status',
  'licenses.filter.policy': 'Policy',
  'licenses.bulk.revoke': 'Revoke selected',
  'licenses.bulk.extend': 'Extend selected',
  'licenses.bulk.export': 'Export CSV',
  'licenses.col.key': 'License key',
  'licenses.col.customer': 'Customer',
  'licenses.col.product': 'Product',
  'licenses.col.status': 'Status',
  'licenses.col.issuedAt': 'Issued',
  'licenses.col.expiresAt': 'Expires',
  'licenses.col.machines': 'Machines',
  'licenses.col.actions': 'Actions',
  'licenses.detail.title': 'License detail',
  'licenses.detail.subtitle': 'Cryptographically signed certificate + machine bindings',
  'licenses.detail.certificate': 'Signed certificate (EdDSA / Ed25519)',
  'licenses.detail.certificate.subtitle': 'Verified locally by the SDK — no network round-trip required to unlock.',
  'licenses.detail.copyCert': 'Copy certificate',
  'licenses.detail.verify': 'Verify signature',
  'licenses.detail.verified': 'Signature verified — payload is authentic',
  'licenses.detail.verifyFailed': 'Signature verification failed',
  'licenses.detail.machineList': 'Bound machines',
  'licenses.detail.auditTrail': 'Audit trail',
  'licenses.detail.actions.revoke': 'Revoke',
  'licenses.detail.actions.suspend': 'Suspend',
  'licenses.detail.actions.extend': 'Extend',
  'licenses.detail.actions.transfer': 'Transfer',
  'licenses.detail.actions.refund': 'Refund',
  'licenses.issueDialog.title': 'Issue a new license',
  'licenses.issueDialog.subtitle': 'Generates a key, signs an offline certificate, and (optionally) charges the wallet.',
  'licenses.issueDialog.customer': 'Customer',
  'licenses.issueDialog.product': 'Product',
  'licenses.issueDialog.policy': 'Policy',
  'licenses.issueDialog.duration': 'Duration (days)',
  'licenses.issueDialog.seats': 'Maximum activations (seats)',
  'licenses.issueDialog.entitlements': 'Entitlements (JSON)',
  'licenses.issueDialog.success': 'License issued and certificate signed',
  'licenses.extendDialog.title': 'Extend license',
  'licenses.extendDialog.days': 'Days to add',
  'licenses.revokeDialog.title': 'Revoke license',
  'licenses.revokeDialog.reason': 'Reason (audit-logged)',
  'licenses.revokeDialog.confirm': 'Revoke now',
  'licenses.revokeDialog.warning': 'Revocation takes effect on the machine\u2019s next heartbeat. Consider issuing a LOCK command first for an instant kill.',
  'licenses.count': '{count} licenses',
  'customers.title': 'Customers',
  'customers.subtitle': 'End-users with licenses, wallets, and Stripe links',
  'customers.col.email': 'Email',
  'customers.col.name': 'Name',
  'customers.col.plan': 'Plan',
  'customers.col.licenses': 'Licenses',
  'customers.col.wallet': 'Wallet',
  'customers.col.created': 'Joined',
  'customers.detail.wallet': 'Wallet',
  'customers.detail.licenses': 'Licenses',
  'customers.detail.transactions': 'Transactions',
  'customers.detail.impersonate': 'View as customer',
  'customers.detail.impersonate.warning': 'Time-boxed and fully audit-logged',
  'customers.count': '{count} customers',
  'machines.title': 'Machines',
  'machines.subtitle': 'Activated devices with tamper signals and remote command authority',
  'machines.col.fingerprint': 'Fingerprint (sha256)',
  'machines.col.machine': 'Machine',
  'machines.col.os': 'OS',
  'machines.col.lastSeen': 'Last seen',
  'machines.col.lockState': 'Lock state',
  'machines.col.actions': 'Actions',
  'machines.detail.title': 'Machine detail',
  'machines.detail.commands': 'Pending commands',
  'machines.detail.tamperSignals': 'Tamper signals',
  'machines.detail.commandHistory': 'Command history',
  'machines.lock.title': 'Lock this machine',
  'machines.lock.subtitle': 'The app will refuse to run (or drop to read-only mode). Fully reversible.',
  'machines.lock.reason': 'Reason',
  'machines.lock.confirm': 'Issue LOCK',
  'machines.wipe.title': 'Wipe license state',
  'machines.wipe.subtitle': 'The app will delete its own local certificate, cached tokens, and config — then refuse to run until re-activated. Only the licensed app\u2019s own sandboxed data; never user documents.',
  'machines.wipe.warning': 'This is the hardest action to walk back with a customer who turns out to be legitimate. Require dual control unless you have a very good reason not to.',
  'machines.wipe.reason': 'Reason (audit-logged)',
  'machines.wipe.dualControl': 'Require a second admin\u2019s approval',
  'machines.wipe.confirm': 'Issue WIPE_LICENSE',
  'machines.unlock': 'Unlock',
  'machines.forceHeartbeat': 'Force heartbeat',
  'machines.escalation.flag': 'Flag',
  'machines.escalation.warn': 'Warn',
  'machines.escalation.lock': 'Lock',
  'machines.escalation.wipe': 'Wipe',
  'machines.escalation.ladder': 'Escalation ladder',
  'machines.count': '{count} machines',
  'audit.title': 'Audit log',
  'audit.subtitle': 'Immutable, append-only trail of every sensitive mutation',
  'audit.col.time': 'Time',
  'audit.col.actor': 'Actor',
  'audit.col.action': 'Action',
  'audit.col.target': 'Target',
  'audit.col.reason': 'Reason',
  'audit.filter.actor': 'Actor',
  'audit.filter.action': 'Action',
  'audit.filter.dateRange': 'Date range',
  'audit.export': 'Export audit trail',
  'audit.immutable': 'Immutable',
  'audit.immutable.desc': 'No UPDATE or DELETE is permitted on AuditLog rows from the application layer.',
  'profile.title': 'Profile',
  'profile.tab.profile': 'Profile',
  'profile.tab.security': 'Security',
  'profile.tab.activity': 'Activity',
  'profile.header.title': 'Account Information',
  'profile.info.title': 'Account Information',
  'profile.info.subtitle': 'Update your display name and contact email.',
  'profile.info.name': 'Display Name',
  'profile.info.name.hint': 'This is how your name appears in the dashboard and audit logs.',
  'profile.info.email': 'Email Address',
  'profile.info.email.readonly': 'Read-only',
  'profile.info.email.editable': 'Editable',
  'profile.info.email.reverification': 'Re-verification required',
  'profile.info.email.readonly.hint': 'Email changes are restricted — contact the account owner to update.',
  'profile.info.email.editable.hint': 'Changing your email will require re-verification.',
  'profile.info.save': 'Save Changes',
  'profile.info.reset': 'Reset',
  'profile.info.saving': 'Saving…',
  'profile.security.title': 'Change Password',
  'profile.security.subtitle': 'For your security, enter your current password to confirm.',
  'profile.security.current': 'Current Password',
  'profile.security.new': 'New Password',
  'profile.security.confirm': 'Confirm New Password',
  'profile.security.rules.length': 'At least 12 characters',
  'profile.security.rules.differs': 'Must differ from current password',
  'profile.security.rules.matches': 'Passwords match',
  'profile.security.ratelimit': 'Rate-limited to 5 changes per 15 minutes',
  'profile.security.change': 'Change Password',
  'profile.security.changing': 'Changing…',
  'profile.activity.title': 'Account Activity',
  'profile.activity.subtitle': 'Key events and security state for your account.',
  'profile.activity.created': 'Account created',
  'profile.activity.updated': 'Profile last updated',
  'profile.activity.verification': 'Email verification',
  'profile.activity.mfa': 'Multi-factor auth',
  'profile.activity.role': 'Role',
  'profile.activity.verified': 'Verified',
  'profile.activity.pending': 'Pending',
  'profile.activity.enabled': 'Enabled',
  'profile.activity.disabled': 'Disabled',
  'profile.callout.title': "Why can't I change my email?",
  'profile.callout.body': "For your account's security, email changes are restricted. Email is the identity anchor for license delivery, billing, and password recovery — changing it requires owner verification. Please contact support to request an email change.",
  'portal.tab.profile': 'Profile',
  'portal.actions.title': 'Account Actions',
  'portal.actions.email': 'Email Address',
  'portal.actions.email.hint': 'Owner-only — resets email verification.',
  'portal.actions.email.change': 'Change',
  'portal.actions.password': 'Password',
  'portal.actions.password.hint': "Send a single-use reset link — owner never sees the new password.",
  'portal.actions.password.reset': 'Reset',
  'login.customer.demo': 'Sign in as Customer (demo)',
  'login.customer.demo.hint': 'Preview the customer portal as Amelia Tan (cus_001)',
  'webhook.delivery.delivered': 'Delivered',
  'webhook.delivery.retrying': 'Retrying',
  'webhook.delivery.dead': 'Dead-lettered',
  'webhook.delivery.replay': 'Replay',
  'webhook.delivery.refresh': 'Refresh',
  'webhook.delivery.empty': 'No deliveries yet. Enqueue a test delivery from the Webhook Simulator.',
  'webhook.delivery.loading': 'Loading deliveries…',
  'wallet.title': 'Wallet & Billing',
  'wallet.subtitle': 'Stripe (fiat) and NOWPayments (crypto) feed the same append-only ledger',
  'wallet.balance': 'Total custodied balance',
  'wallet.addFunds': 'Add balance',
  'wallet.deposit': 'Deposit',
  'wallet.deposit.method.stripe': 'Card (Stripe)',
  'wallet.deposit.method.nowpayments': 'Crypto (NOWPayments)',
  'wallet.deposit.coin': 'Coin',
  'wallet.deposit.amount': 'Amount (USD)',
  'wallet.deposit.address': 'Deposit address',
  'wallet.deposit.scan': 'Scan to pay',
  'wallet.deposit.confirmed': 'Confirmed',
  'wallet.deposit.pending': 'Pending',
  'wallet.deposit.failed': 'Failed',
  'wallet.transactions': 'Transactions',
  'wallet.transactions.subtitle': 'Append-only ledger — balance is always the derived sum',
  'wallet.col.time': 'Time',
  'wallet.col.type': 'Type',
  'wallet.col.amount': 'Amount',
  'wallet.col.provider': 'Provider',
  'wallet.col.status': 'Status',
  'wallet.col.reference': 'Reference',
  'wallet.type.deposit': 'Deposit',
  'wallet.type.withdrawal': 'Withdrawal',
  'wallet.type.adjustment': 'Adjustment',
  'wallet.type.refund': 'Refund',
  'wallet.provider.stripe': 'Stripe',
  'wallet.provider.nowpayments': 'NOWPayments',
  'wallet.export': 'Export CSV',
  'wallet.ledger.note': 'Ledger invariant',
  'wallet.ledger.note.desc': 'balanceCents only changes inside the same DB transaction that inserts a WalletTransaction — never written directly.',
  'support.title': 'Support inbox',
  'support.subtitle': 'Customer-reported issues and in-product bug reports',
  'support.col.id': 'ID',
  'support.col.subject': 'Subject',
  'support.col.customer': 'Customer',
  'support.col.status': 'Status',
  'support.col.priority': 'Priority',
  'support.col.updated': 'Updated',
  'support.new': 'New ticket',
  'support.reply': 'Reply',
  'support.escalate': 'Escalate',
  'support.resolve': 'Resolve',
  'support.count': '{count} tickets',
  'settings.title': 'Settings',
  'settings.subtitle': 'Organization, policies, API keys, webhooks, and security posture',
  'settings.tab.organization': 'Organization',
  'settings.tab.policies': 'Policies',
  'settings.tab.apiKeys': 'API keys',
  'settings.tab.webhooks': 'Webhooks',
  'settings.tab.security': 'Security',
  'settings.tab.i18n': 'Localization',
  'settings.org.name': 'Organization name',
  'settings.org.slug': 'Slug',
  'settings.org.plan': 'Plan',
  'settings.policies.title': 'License policies',
  'settings.policies.create': 'New policy',
  'settings.policies.col.name': 'Name',
  'settings.policies.col.type': 'Type',
  'settings.policies.col.duration': 'Duration',
  'settings.policies.col.seats': 'Seats',
  'settings.policies.col.heartbeat': 'Heartbeat',
  'settings.policies.col.grace': 'Grace',
  'settings.apiKeys.title': 'API keys',
  'settings.apiKeys.create': 'Create API key',
  'settings.apiKeys.warning': 'Keys are shown once at creation. Store immediately in a secrets manager.',
  'settings.apiKeys.col.name': 'Name',
  'settings.apiKeys.col.prefix': 'Prefix',
  'settings.apiKeys.col.scopes': 'Scopes',
  'settings.apiKeys.col.lastUsed': 'Last used',
  'settings.apiKeys.col.created': 'Created',
  'settings.apiKeys.col.actions': 'Actions',
  'settings.apiKeys.rotate': 'Rotate',
  'settings.apiKeys.revoke': 'Revoke',
  'settings.webhooks.title': 'Webhook endpoints',
  'settings.webhooks.create': 'Add endpoint',
  'settings.webhooks.col.url': 'URL',
  'settings.webhooks.col.events': 'Events',
  'settings.webhooks.col.status': 'Status',
  'settings.webhooks.col.secret': 'Signing secret',
  'settings.security.passkey': 'Passkey login',
  'settings.security.totp': 'TOTP authenticator',
  'settings.security.backup': 'Backup codes',
  'settings.security.passkey.desc': 'WebAuthn / FIDO2 with conditional UI autofill — primary sign-in path.',
  'settings.security.totp.desc': 'RFC 6238 with a per-user encrypted secret and 10 single-use recovery codes.',
  'settings.security.backup.desc': 'Hashed like passwords, single-use, rotated on use. Use only when you lose your authenticator.',
  'settings.security.enroll': 'Enroll',
  'settings.security.recovery': 'View recovery codes',
  'settings.i18n.title': 'Internationalization',
  'settings.i18n.subtitle': 'Five launch locales — ar is full RTL',
  'settings.i18n.active': 'Active locale',
  'settings.i18n.preview': 'Preview',
  'settings.i18n.rtl': 'Right-to-left',
  'settings.i18n.rtl.desc': 'Arabic flips layout direction. CSS logical properties ensure no parallel hand-mirrored components.',
  'common.duration.days': '{count} days',
  'common.duration.hours': '{count} hours',
  'common.duration.minutes': '{count} min',
  'common.duration.forever': 'Perpetual',
  'common.since': 'since',
  'common.ago': 'ago',
  'common.justNow': 'just now',
  'common.minutes': '{count} minutes ago',
  'common.hours': '{count} hours ago',
  'common.days': '{count} days ago',
  'common.weeks': '{count} weeks ago',
  'common.months': '{count} months ago',
};

// ------------------------------------------------------------------
// French
// ------------------------------------------------------------------
const fr: TranslationCatalog = {
  'app.name': 'Aegis',
  'app.tagline': 'Licences, droits et authentification',
  'nav.dashboard': 'Tableau de bord',
  'nav.licenses': 'Licences',
  'nav.customers': 'Clients',
  'nav.machines': 'Machines',
  'nav.audit': 'Journal d\u2019audit',
  'nav.wallet': 'Portefeuille & Facturation',
  'nav.support': 'Support',
  'nav.settings': 'Paramètres',
  'nav.group.overview': 'Vue d\u2019ensemble',
  'nav.group.commerce': 'Commerce',
  'nav.group.security': 'Sécurité',
  'nav.group.system': 'Système',
  'theme.toggle': 'Changer de thème',
  'theme.light': 'Clair',
  'theme.dark': 'Sombre',
  'theme.system': 'Système',
  'locale.switch': 'Changer de langue',
  'login.title': 'Se connecter à Aegis',
  'login.subtitle': 'Utilisez une clé d\u2019accès pour une connexion rapide et résistante au hameçonnage.',
  'login.email': 'E-mail',
  'login.password': 'Mot de passe',
  'login.continue': 'Continuer',
  'login.passkey': 'Continuer avec une clé d\u2019accès',
  'login.passkey.subtitle': 'Face ID, Touch ID, Windows Hello ou une clé de sécurité FIDO2.',
  'login.totp': 'Utiliser un code à 6 chiffres',
  'login.totp.subtitle': 'Depuis votre application d\u2019authentification.',
  'login.totp.placeholder': '000000',
  'login.backup': 'Utiliser un code de secours',
  'login.divider.or': 'ou',
  'login.remember': 'Faire confiance à cet appareil pendant 30 jours',
  'login.forgot': 'Mot de passe oublié ?',
  'login.demo': 'Version démo — n\u2019importe quel e-mail + mot de passe fonctionne',
  'login.secure': 'AAL2 requis pour Admin / Owner',
  'login.feature.passkey': 'Clé d\u2019accès prioritaire',
  'login.feature.passkey.desc': 'WebAuthn / FIDO2 avec remplissage automatique conditionnel',
  'login.feature.totp': 'Repli TOTP',
  'login.feature.totp.desc': 'RFC 6238 avec 10 codes de secours à usage unique',
  'login.feature.device': 'Device Grant',
  'login.feature.device.desc': 'OAuth 2.0 RFC 8628 pour applications desktop',
  'login.feature.kms': 'Signature KMS',
  'login.feature.kms.desc': 'Clés Ed25519 isolées dans un module dédié',
  'common.search': 'Rechercher',
  'common.filter': 'Filtrer',
  'common.actions': 'Actions',
  'common.status': 'Statut',
  'common.created': 'Créé',
  'common.updated': 'Mis à jour',
  'common.expires': 'Expire',
  'common.customer': 'Client',
  'common.product': 'Produit',
  'common.policy': 'Politique',
  'common.issued': 'Émis',
  'common.cancel': 'Annuler',
  'common.confirm': 'Confirmer',
  'common.save': 'Enregistrer',
  'common.close': 'Fermer',
  'common.export': 'Exporter',
  'common.refresh': 'Actualiser',
  'common.copy': 'Copier',
  'common.copied': 'Copié',
  'common.next': 'Suivant',
  'common.previous': 'Précédent',
  'common.of': 'sur',
  'common.results': 'résultats',
  'common.all': 'Tous',
  'common.none': 'Aucun',
  'common.yes': 'Oui',
  'common.no': 'Non',
  'common.enable': 'Activer',
  'common.disable': 'Désactiver',
  'common.delete': 'Supprimer',
  'common.view': 'Voir',
  'common.edit': 'Modifier',
  'common.detail': 'Détails',
  'common.loadMore': 'Charger plus',
  'common.loading': 'Chargement…',
  'common.empty': 'Rien pour l\u2019instant',
  'common.id': 'ID',
  'common.key': 'Clé',
  'common.type': 'Type',
  'common.plan': 'Plan',
  'common.balance': 'Solde',
  'common.amount': 'Montant',
  'common.currency': 'Devise',
  'common.date': 'Date',
  'common.actor': 'Acteur',
  'common.action': 'Action',
  'common.target': 'Cible',
  'common.reason': 'Raison',
  'common.riskScore': 'Score de risque',
  'common.machine': 'Machine',
  'common.fingerprint': 'Empreinte',
  'common.os': 'OS',
  'common.version': 'Version',
  'common.lastSeen': 'Dernière activité',
  'common.activated': 'Activé',
  'common.deactivated': 'Désactivé',
  'common.heartbeat': 'Pulsation',
  'common.grace': 'Délai de grâce',
  'common.entitlements': 'Droits',
  'common.features': 'Fonctionnalités',
  'common.seats': 'Sièges',
  'common.duration': 'Durée',
  'common.maxActivations': 'Activations max',
  'status.active': 'Actif',
  'status.pending': 'En attente',
  'status.trial': 'Essai',
  'status.expired': 'Expiré',
  'status.suspended': 'Suspendu',
  'status.revoked': 'Révoqué',
  'status.banned': 'Banni',
  'status.normal': 'Normal',
  'status.warned': 'Averti',
  'status.locked': 'Verrouillé',
  'status.wiped': 'Effacé',
  'status.confirmed': 'Confirmé',
  'status.failed': 'Échec',
  'status.delivered': 'Livré',
  'status.acknowledged': 'Acquitté',
  'status.open': 'Ouvert',
  'status.resolved': 'Résolu',
  'status.escalated': 'Escaladé',
  'overview.title': 'Vue d\u2019ensemble',
  'overview.subtitle': 'Aperçu en temps réel de votre parc de licences',
  'overview.kpi.activeLicenses': 'Licences actives',
  'overview.kpi.mrr': 'Revenu récurrent mensuel',
  'overview.kpi.machines': 'Machines activées',
  'overview.kpi.wallet': 'Soldes déposités',
  'overview.kpi.delta.week': 'vs semaine dernière',
  'overview.kpi.delta.month': 'vs mois dernier',
  'overview.kpi.vsLastPeriod': 'vs période précédente',
  'overview.chart.mrr': 'Tendance MRR',
  'overview.chart.mrr.subtitle': 'Net du churn et des expansions (Stripe)',
  'overview.chart.activations': 'Activations',
  'overview.chart.activations.subtitle': 'Nouvelles activations quotidiennes (30 derniers jours)',
  'overview.chart.geo': 'Distribution géographique',
  'overview.chart.geo.subtitle': 'Machines activées par pays',
  'overview.chart.tamper': 'Signaux de falsification',
  'overview.chart.tamper.subtitle': '14 derniers jours — signaux scorés par machine',
  'overview.activity.title': 'Activité récente',
  'overview.activity.subtitle': 'Points marquants du journal d\u2019audit',
  'overview.alerts.title': 'Alertes de sécurité',
  'overview.alerts.subtitle': 'Signaux de falsification et événements à haut risque',
  'overview.alerts.empty': 'Aucune alerte active — tout semble propre.',
  'overview.widgetGrid.hint': 'Faites glisser les poignées pour redimensionner. La mise en page est sauvegardée par utilisateur.',
  'overview.widgetGrid.reset': 'Réinitialiser la mise en page',
  'licenses.title': 'Licences',
  'licenses.subtitle': 'Clés émises, machine à états et certificats signés',
  'licenses.issue': 'Émettre une licence',
  'licenses.searchPlaceholder': 'Rechercher par clé, client ou produit…',
  'licenses.filter.status': 'Statut',
  'licenses.filter.policy': 'Politique',
  'licenses.bulk.revoke': 'Révoquer la sélection',
  'licenses.bulk.extend': 'Prolonger la sélection',
  'licenses.bulk.export': 'Exporter CSV',
  'licenses.col.key': 'Clé de licence',
  'licenses.col.customer': 'Client',
  'licenses.col.product': 'Produit',
  'licenses.col.status': 'Statut',
  'licenses.col.issuedAt': 'Émis',
  'licenses.col.expiresAt': 'Expire',
  'licenses.col.machines': 'Machines',
  'licenses.col.actions': 'Actions',
  'licenses.detail.title': 'Détail de la licence',
  'licenses.detail.subtitle': 'Certificat signé + liaisons machine',
  'licenses.detail.certificate': 'Certificat signé (EdDSA / Ed25519)',
  'licenses.detail.certificate.subtitle': 'Vérifié localement par le SDK — aucun aller-retour réseau requis.',
  'licenses.detail.copyCert': 'Copier le certificat',
  'licenses.detail.verify': 'Vérifier la signature',
  'licenses.detail.verified': 'Signature vérifiée — la charge utile est authentique',
  'licenses.detail.verifyFailed': 'Échec de la vérification de la signature',
  'licenses.detail.machineList': 'Machines liées',
  'licenses.detail.auditTrail': 'Piste d\u2019audit',
  'licenses.detail.actions.revoke': 'Révoquer',
  'licenses.detail.actions.suspend': 'Suspendre',
  'licenses.detail.actions.extend': 'Prolonger',
  'licenses.detail.actions.transfer': 'Transférer',
  'licenses.detail.actions.refund': 'Rembourser',
  'licenses.issueDialog.title': 'Émettre une nouvelle licence',
  'licenses.issueDialog.subtitle': 'Génère une clé, signe un certificat hors ligne et (optionnellement) débite le portefeuille.',
  'licenses.issueDialog.customer': 'Client',
  'licenses.issueDialog.product': 'Produit',
  'licenses.issueDialog.policy': 'Politique',
  'licenses.issueDialog.duration': 'Durée (jours)',
  'licenses.issueDialog.seats': 'Activations maximum (sièges)',
  'licenses.issueDialog.entitlements': 'Droits (JSON)',
  'licenses.issueDialog.success': 'Licence émise et certificat signé',
  'licenses.extendDialog.title': 'Prolonger la licence',
  'licenses.extendDialog.days': 'Jours à ajouter',
  'licenses.revokeDialog.title': 'Révoquer la licence',
  'licenses.revokeDialog.reason': 'Raison (journalisée)',
  'licenses.revokeDialog.confirm': 'Révoquer maintenant',
  'licenses.revokeDialog.warning': 'La révocation prend effet à la prochaine pulsation. Envisagez d\u2019émettre un LOCK pour un arrêt immédiat.',
  'licenses.count': '{count} licences',
  'customers.title': 'Clients',
  'customers.subtitle': 'Utilisateurs finaux avec licences, portefeuilles et liens Stripe',
  'customers.col.email': 'E-mail',
  'customers.col.name': 'Nom',
  'customers.col.plan': 'Plan',
  'customers.col.licenses': 'Licences',
  'customers.col.wallet': 'Portefeuille',
  'customers.col.created': 'Inscrit',
  'customers.detail.wallet': 'Portefeuille',
  'customers.detail.licenses': 'Licences',
  'customers.detail.transactions': 'Transactions',
  'customers.detail.impersonate': 'Voir comme le client',
  'customers.detail.impersonate.warning': 'Limité dans le temps et entièrement journalisé',
  'customers.count': '{count} clients',
  'machines.title': 'Machines',
  'machines.subtitle': 'Appareils activés avec signaux de falsification et autorité de commande à distance',
  'machines.col.fingerprint': 'Empreinte (sha256)',
  'machines.col.machine': 'Machine',
  'machines.col.os': 'OS',
  'machines.col.lastSeen': 'Dernière activité',
  'machines.col.lockState': 'État',
  'machines.col.actions': 'Actions',
  'machines.detail.title': 'Détail machine',
  'machines.detail.commands': 'Commandes en attente',
  'machines.detail.tamperSignals': 'Signaux de falsification',
  'machines.detail.commandHistory': 'Historique des commandes',
  'machines.lock.title': 'Verrouiller cette machine',
  'machines.lock.subtitle': 'L\u2019application refusera de démarrer (ou passera en lecture seule). Entièrement réversible.',
  'machines.lock.reason': 'Raison',
  'machines.lock.confirm': 'Émettre LOCK',
  'machines.wipe.title': 'Effacer l\u2019état de la licence',
  'machines.wipe.subtitle': 'L\u2019application supprimera son propre certificat local, ses jetons mis en cache et sa configuration — puis refusera de démarrer jusqu\u2019à une réactivation. Uniquement les données sandboxées de l\u2019application ; jamais les documents utilisateur.',
  'machines.wipe.warning': 'C\u2019est l\u2019action la plus difficile à annuler auprès d\u2019un client légitime. Exigez un double contrôle sauf raison majeure.',
  'machines.wipe.reason': 'Raison (journalisée)',
  'machines.wipe.dualControl': 'Exiger l\u2019approbation d\u2019un second administrateur',
  'machines.wipe.confirm': 'Émettre WIPE_LICENSE',
  'machines.unlock': 'Déverrouiller',
  'machines.forceHeartbeat': 'Forcer la pulsation',
  'machines.escalation.flag': 'Signaler',
  'machines.escalation.warn': 'Avertir',
  'machines.escalation.lock': 'Verrouiller',
  'machines.escalation.wipe': 'Effacer',
  'machines.escalation.ladder': 'Échelle d\u2019escalade',
  'machines.count': '{count} machines',
  'audit.title': 'Journal d\u2019audit',
  'audit.subtitle': 'Trace immuable et à ajout unique de chaque mutation sensible',
  'audit.col.time': 'Heure',
  'audit.col.actor': 'Acteur',
  'audit.col.action': 'Action',
  'audit.col.target': 'Cible',
  'audit.col.reason': 'Raison',
  'audit.filter.actor': 'Acteur',
  'audit.filter.action': 'Action',
  'audit.filter.dateRange': 'Plage de dates',
  'audit.export': 'Exporter la piste d\u2019audit',
  'audit.immutable': 'Immuable',
  'audit.immutable.desc': 'Aucun UPDATE ou DELETE n\u2019est permis sur les lignes AuditLog depuis la couche applicative.',
  'wallet.title': 'Portefeuille & Facturation',
  'wallet.subtitle': 'Stripe (fiat) et NOWPayments (crypto) alimentent le même registre à ajout unique',
  'wallet.balance': 'Solde total déposité',
  'wallet.addFunds': 'Ajouter du solde',
  'wallet.deposit': 'Dépôt',
  'wallet.deposit.method.stripe': 'Carte (Stripe)',
  'wallet.deposit.method.nowpayments': 'Crypto (NOWPayments)',
  'wallet.deposit.coin': 'Crypto',
  'wallet.deposit.amount': 'Montant (USD)',
  'wallet.deposit.address': 'Adresse de dépôt',
  'wallet.deposit.scan': 'Scanner pour payer',
  'wallet.deposit.confirmed': 'Confirmé',
  'wallet.deposit.pending': 'En attente',
  'wallet.deposit.failed': 'Échec',
  'wallet.transactions': 'Transactions',
  'wallet.transactions.subtitle': 'Registre à ajout unique — le solde est toujours la somme dérivée',
  'wallet.col.time': 'Heure',
  'wallet.col.type': 'Type',
  'wallet.col.amount': 'Montant',
  'wallet.col.provider': 'Fournisseur',
  'wallet.col.status': 'Statut',
  'wallet.col.reference': 'Référence',
  'wallet.type.deposit': 'Dépôt',
  'wallet.type.withdrawal': 'Retrait',
  'wallet.type.adjustment': 'Ajustement',
  'wallet.type.refund': 'Remboursement',
  'wallet.provider.stripe': 'Stripe',
  'wallet.provider.nowpayments': 'NOWPayments',
  'wallet.export': 'Exporter CSV',
  'wallet.ledger.note': 'Invariant du registre',
  'wallet.ledger.note.desc': 'balanceCents ne change qu\u2019au sein de la même transaction DB qui insère un WalletTransaction — jamais écrit directement.',
  'support.title': 'Boîte de support',
  'support.subtitle': 'Problèmes signalés par les clients et rapports de bug in-app',
  'support.col.id': 'ID',
  'support.col.subject': 'Sujet',
  'support.col.customer': 'Client',
  'support.col.status': 'Statut',
  'support.col.priority': 'Priorité',
  'support.col.updated': 'Mis à jour',
  'support.new': 'Nouveau ticket',
  'support.reply': 'Répondre',
  'support.escalate': 'Escalader',
  'support.resolve': 'Résoudre',
  'support.count': '{count} tickets',
  'settings.title': 'Paramètres',
  'settings.subtitle': 'Organisation, politiques, clés API, webhooks et sécurité',
  'settings.tab.organization': 'Organisation',
  'settings.tab.policies': 'Politiques',
  'settings.tab.apiKeys': 'Clés API',
  'settings.tab.webhooks': 'Webhooks',
  'settings.tab.security': 'Sécurité',
  'settings.tab.i18n': 'Localisation',
  'settings.org.name': 'Nom de l\u2019organisation',
  'settings.org.slug': 'Slug',
  'settings.org.plan': 'Plan',
  'settings.policies.title': 'Politiques de licence',
  'settings.policies.create': 'Nouvelle politique',
  'settings.policies.col.name': 'Nom',
  'settings.policies.col.type': 'Type',
  'settings.policies.col.duration': 'Durée',
  'settings.policies.col.seats': 'Sièges',
  'settings.policies.col.heartbeat': 'Pulsation',
  'settings.policies.col.grace': 'Grâce',
  'settings.apiKeys.title': 'Clés API',
  'settings.apiKeys.create': 'Créer une clé',
  'settings.apiKeys.warning': 'Les clés ne sont affichées qu\u2019une fois à la création. Stockez-les immédiatement dans un gestionnaire de secrets.',
  'settings.apiKeys.col.name': 'Nom',
  'settings.apiKeys.col.prefix': 'Préfixe',
  'settings.apiKeys.col.scopes': 'Portées',
  'settings.apiKeys.col.lastUsed': 'Dernière utilisation',
  'settings.apiKeys.col.created': 'Créée',
  'settings.apiKeys.col.actions': 'Actions',
  'settings.apiKeys.rotate': 'Pivoter',
  'settings.apiKeys.revoke': 'Révoquer',
  'settings.webhooks.title': 'Endpoints webhook',
  'settings.webhooks.create': 'Ajouter un endpoint',
  'settings.webhooks.col.url': 'URL',
  'settings.webhooks.col.events': 'Événements',
  'settings.webhooks.col.status': 'Statut',
  'settings.webhooks.col.secret': 'Secret de signature',
  'settings.security.passkey': 'Connexion par clé d\u2019accès',
  'settings.security.totp': 'Authentificateur TOTP',
  'settings.security.backup': 'Codes de secours',
  'settings.security.passkey.desc': 'WebAuthn / FIDO2 avec remplissage automatique — chemin principal.',
  'settings.security.totp.desc': 'RFC 6238 avec secret chiffré par utilisateur et 10 codes de secours à usage unique.',
  'settings.security.backup.desc': 'Hachés comme les mots de passe, à usage unique, pivotés à l\u2019usage.',
  'settings.security.enroll': 'Inscrire',
  'settings.security.recovery': 'Voir les codes de récupération',
  'settings.i18n.title': 'Internationalisation',
  'settings.i18n.subtitle': 'Cinq locales au lancement — ar est RTL complet',
  'settings.i18n.active': 'Locale active',
  'settings.i18n.preview': 'Aperçu',
  'settings.i18n.rtl': 'Droite-à-gauche',
  'settings.i18n.rtl.desc': 'L\u2019arabe inverse la direction. Les propriétés logiques CSS évitent tout composant miroir manuel.',
  'common.duration.days': '{count} jours',
  'common.duration.hours': '{count} heures',
  'common.duration.minutes': '{count} min',
  'common.duration.forever': 'Perpétuelle',
  'common.since': 'depuis',
  'common.ago': 'il y a',
  'common.justNow': 'à l\u2019instant',
  'common.minutes': 'il y a {count} minutes',
  'common.hours': 'il y a {count} heures',
  'common.days': 'il y a {count} jours',
  'common.weeks': 'il y a {count} semaines',
  'common.months': 'il y a {count} mois',
};

// ------------------------------------------------------------------
// Arabic (Modern Standard) — full RTL, six plural forms where used
// ------------------------------------------------------------------
const ar: TranslationCatalog = {
  'app.name': 'Aegis',
  'app.tagline': 'ترخيص وصلاحيات ومصادقة',
  'nav.dashboard': 'لوحة التحكم',
  'nav.licenses': 'التراخيص',
  'nav.customers': 'العملاء',
  'nav.machines': 'الأجهزة',
  'nav.audit': 'سجل التدقيق',
  'nav.wallet': 'المحفظة والفوترة',
  'nav.support': 'الدعم',
  'nav.settings': 'الإعدادات',
  'nav.group.overview': 'نظرة عامة',
  'nav.group.commerce': 'التجارة',
  'nav.group.security': 'الأمان',
  'nav.group.system': 'النظام',
  'theme.toggle': 'تبديل المظهر',
  'theme.light': 'فاتح',
  'theme.dark': 'داكن',
  'theme.system': 'النظام',
  'locale.switch': 'تغيير اللغة',
  'login.title': 'تسجيل الدخول إلى Aegis',
  'login.subtitle': 'استخدم مفتاح مرور لتسجيل دخول سريع ومقاوم للتصيد.',
  'login.email': 'البريد الإلكتروني',
  'login.password': 'كلمة المرور',
  'login.continue': 'متابعة',
  'login.passkey': 'المتابعة بمفتاح مرور',
  'login.passkey.subtitle': 'Face ID أو Touch ID أو Windows Hello أو مفتاح أمان FIDO2.',
  'login.totp': 'استخدام رمز مكوّن من 6 أرقام',
  'login.totp.subtitle': 'من تطبيق المصادقة لديك.',
  'login.totp.placeholder': '000000',
  'login.backup': 'استخدام رمز احتياطي',
  'login.divider.or': 'أو',
  'login.remember': 'الثق بهذا الجهاز لمدة 30 يومًا',
  'login.forgot': 'هل نسيت كلمة المرور؟',
  'login.demo': 'نسخة تجريبية — أي بريد وكلمة مرور يدخلون',
  'login.secure': 'AAL2 مطلوب للمشرف / المالك',
  'login.feature.passkey': 'مفاتيح المرور أولاً',
  'login.feature.passkey.desc': 'WebAuthn / FIDO2 مع التعبئة التلقائية الشرطية',
  'login.feature.totp': 'بديل TOTP',
  'login.feature.totp.desc': 'RFC 6238 مع 10 رموز احتياطية للاستخدام مرة واحدة',
  'login.feature.device': 'منح الجهاز',
  'login.feature.device.desc': 'OAuth 2.0 RFC 8628 لتطبيقات سطح المكتب',
  'login.feature.kms': 'توقيع مدعوم بـ KMS',
  'login.feature.kms.desc': 'مفاتيح Ed25519 معزولة في وحدة مخصصة',
  'common.search': 'بحث',
  'common.filter': 'تصفية',
  'common.actions': 'إجراءات',
  'common.status': 'الحالة',
  'common.created': 'أُنشئ',
  'common.updated': 'حُدّث',
  'common.expires': 'ينتهي',
  'common.customer': 'العميل',
  'common.product': 'المنتج',
  'common.policy': 'السياسة',
  'common.issued': 'صدر',
  'common.cancel': 'إلغاء',
  'common.confirm': 'تأكيد',
  'common.save': 'حفظ',
  'common.close': 'إغلاق',
  'common.export': 'تصدير',
  'common.refresh': 'تحديث',
  'common.copy': 'نسخ',
  'common.copied': 'تم النسخ',
  'common.next': 'التالي',
  'common.previous': 'السابق',
  'common.of': 'من',
  'common.results': 'نتائج',
  'common.all': 'الكل',
  'common.none': 'لا شيء',
  'common.yes': 'نعم',
  'common.no': 'لا',
  'common.enable': 'تفعيل',
  'common.disable': 'تعطيل',
  'common.delete': 'حذف',
  'common.view': 'عرض',
  'common.edit': 'تحرير',
  'common.detail': 'تفاصيل',
  'common.loadMore': 'تحميل المزيد',
  'common.loading': 'جارٍ التحميل…',
  'common.empty': 'لا شيء هنا بعد',
  'common.id': 'المعرّف',
  'common.key': 'المفتاح',
  'common.type': 'النوع',
  'common.plan': 'الخطة',
  'common.balance': 'الرصيد',
  'common.amount': 'المبلغ',
  'common.currency': 'العملة',
  'common.date': 'التاريخ',
  'common.actor': 'الفاعل',
  'common.action': 'الإجراء',
  'common.target': 'الهدف',
  'common.reason': 'السبب',
  'common.riskScore': 'درجة المخاطرة',
  'common.machine': 'الجهاز',
  'common.fingerprint': 'البصمة',
  'common.os': 'النظام',
  'common.version': 'الإصدار',
  'common.lastSeen': 'آخر ظهور',
  'common.activated': 'مُفعّل',
  'common.deactivated': 'مُلغى التفعيل',
  'common.heartbeat': 'نبضة',
  'common.grace': 'فترة السماح',
  'common.entitlements': 'الصلاحيات',
  'common.features': 'الميزات',
  'common.seats': 'المقاعد',
  'common.duration': 'المدة',
  'common.maxActivations': 'أقصى تفعيلات',
  'status.active': 'نشط',
  'status.pending': 'معلّق',
  'status.trial': 'تجريبي',
  'status.expired': 'منتهٍ',
  'status.suspended': 'موقوف',
  'status.revoked': 'مُلغى',
  'status.banned': 'محظور',
  'status.normal': 'طبيعي',
  'status.warned': 'محذّر',
  'status.locked': 'مقفل',
  'status.wiped': 'ممحو',
  'status.confirmed': 'مؤكد',
  'status.failed': 'فاشل',
  'status.delivered': 'تم التسليم',
  'status.acknowledged': 'تم الإقرار',
  'status.open': 'مفتوح',
  'status.resolved': 'تم الحل',
  'status.escalated': 'تصعيد',
  'overview.title': 'نظرة عامة',
  'overview.subtitle': 'لقطة حية لمحفظة الترخيص لديك',
  'overview.kpi.activeLicenses': 'التراخيص النشطة',
  'overview.kpi.mrr': 'الإيراد المتكرر الشهري',
  'overview.kpi.machines': 'الأجهزة المفعّلة',
  'overview.kpi.wallet': 'أرصدة المحفظة (مودعة)',
  'overview.kpi.delta.week': 'مقارنة بالأسبوع الماضي',
  'overview.kpi.delta.month': 'مقارنة بالشهر الماضي',
  'overview.kpi.vsLastPeriod': 'مقارنة بالفترة السابقة',
  'overview.chart.mrr': 'اتجاه الإيراد المتكرر',
  'overview.chart.mrr.subtitle': 'صافي التسرب والتوسعات (Stripe)',
  'overview.chart.activations': 'التفعيلات',
  'overview.chart.activations.subtitle': 'تفعيلات يومية جديدة (آخر 30 يومًا)',
  'overview.chart.geo': 'التوزيع الجغرافي',
  'overview.chart.geo.subtitle': 'الأجهزة المفعّلة حسب البلد',
  'overview.chart.tamper': 'إشارات العبث',
  'overview.chart.tamper.subtitle': 'آخر 14 يومًا — إشارات مسجّلة لكل جهاز',
  'overview.activity.title': 'النشاط الأخير',
  'overview.activity.subtitle': 'أبرز أحداث سجل التدقيق',
  'overview.alerts.title': 'تنبيهات الأمان',
  'overview.alerts.subtitle': 'إشارات العبث والأحداث عالية المخاطر',
  'overview.alerts.empty': 'لا توجد تنبيهات نشطة — كل شيء يبدو نظيفًا.',
  'overview.widgetGrid.hint': 'اسحب المقابض لتغيير الحجم. يُحفظ التخطيط لكل مستخدم.',
  'overview.widgetGrid.reset': 'إعادة تعيين التخطيط',
  'licenses.title': 'التراخيص',
  'licenses.subtitle': 'المفاتيح الصادرة، آلة الحالة، والشهادات الموقّعة',
  'licenses.issue': 'إصدار ترخيص',
  'licenses.searchPlaceholder': 'ابحث بالمفتاح أو العميل أو المنتج…',
  'licenses.filter.status': 'الحالة',
  'licenses.filter.policy': 'السياسة',
  'licenses.bulk.revoke': 'إلغاء المحدد',
  'licenses.bulk.extend': 'تمديد المحدد',
  'licenses.bulk.export': 'تصدير CSV',
  'licenses.col.key': 'مفتاح الترخيص',
  'licenses.col.customer': 'العميل',
  'licenses.col.product': 'المنتج',
  'licenses.col.status': 'الحالة',
  'licenses.col.issuedAt': 'صدر',
  'licenses.col.expiresAt': 'ينتهي',
  'licenses.col.machines': 'الأجهزة',
  'licenses.col.actions': 'إجراءات',
  'licenses.detail.title': 'تفاصيل الترخيص',
  'licenses.detail.subtitle': 'شهادة موقّعة + روابط الأجهزة',
  'licenses.detail.certificate': 'شهادة موقّعة (EdDSA / Ed25519)',
  'licenses.detail.certificate.subtitle': 'يتم التحقق منها محليًا بواسطة SDK — لا حاجة لاتصال شبكة.',
  'licenses.detail.copyCert': 'نسخ الشهادة',
  'licenses.detail.verify': 'تحقق من التوقيع',
  'licenses.detail.verified': 'تم التحقق من التوقيع — الحمولة موثوقة',
  'licenses.detail.verifyFailed': 'فشل التحقق من التوقيع',
  'licenses.detail.machineList': 'الأجهزة المرتبطة',
  'licenses.detail.auditTrail': 'مسار التدقيق',
  'licenses.detail.actions.revoke': 'إلغاء',
  'licenses.detail.actions.suspend': 'إيقاف',
  'licenses.detail.actions.extend': 'تمديد',
  'licenses.detail.actions.transfer': 'نقل',
  'licenses.detail.actions.refund': 'استرداد',
  'licenses.issueDialog.title': 'إصدار ترخيص جديد',
  'licenses.issueDialog.subtitle': 'ينشئ مفتاحًا، يوقّع شهادة دون اتصال، و(اختياريًا) يخصم المحفظة.',
  'licenses.issueDialog.customer': 'العميل',
  'licenses.issueDialog.product': 'المنتج',
  'licenses.issueDialog.policy': 'السياسة',
  'licenses.issueDialog.duration': 'المدة (أيام)',
  'licenses.issueDialog.seats': 'أقصى تفعيلات (مقاعد)',
  'licenses.issueDialog.entitlements': 'الصلاحيات (JSON)',
  'licenses.issueDialog.success': 'تم إصدار الترخيص وتوقيع الشهادة',
  'licenses.extendDialog.title': 'تمديد الترخيص',
  'licenses.extendDialog.days': 'أيام للإضافة',
  'licenses.revokeDialog.title': 'إلغاء الترخيص',
  'licenses.revokeDialog.reason': 'السبب (مُسجّل)',
  'licenses.revokeDialog.confirm': 'إلغاء الآن',
  'licenses.revokeDialog.warning': 'يسري الإلغاء عند النبضة التالية. فكر في إصدار أمر LOCK للإيقاف الفوري.',
  'licenses.count': '{count} تراخيص',
  'customers.title': 'العملاء',
  'customers.subtitle': 'المستخدمون النهائيون مع التراخيص والمحافظ وروابط Stripe',
  'customers.col.email': 'البريد الإلكتروني',
  'customers.col.name': 'الاسم',
  'customers.col.plan': 'الخطة',
  'customers.col.licenses': 'التراخيص',
  'customers.col.wallet': 'المحفظة',
  'customers.col.created': 'انضم',
  'customers.detail.wallet': 'المحفظة',
  'customers.detail.licenses': 'التراخيص',
  'customers.detail.transactions': 'المعاملات',
  'customers.detail.impersonate': 'العرض كعميل',
  'customers.detail.impersonate.warning': 'محدود بوقت ومسجّل بالكامل',
  'customers.count': '{count} عملاء',
  'machines.title': 'الأجهزة',
  'machines.subtitle': 'الأجهزة المفعّلة مع إشارات العبث وسلطة الأوامر عن بعد',
  'machines.col.fingerprint': 'البصمة (sha256)',
  'machines.col.machine': 'الجهاز',
  'machines.col.os': 'النظام',
  'machines.col.lastSeen': 'آخر ظهور',
  'machines.col.lockState': 'الحالة',
  'machines.col.actions': 'إجراءات',
  'machines.detail.title': 'تفاصيل الجهاز',
  'machines.detail.commands': 'أوامر معلّقة',
  'machines.detail.tamperSignals': 'إشارات العبث',
  'machines.detail.commandHistory': 'سجل الأوامر',
  'machines.lock.title': 'قفل هذا الجهاز',
  'machines.lock.subtitle': 'سيرفض التطبيق التشغيل (أو سينزل لوضع القراءة فقط). قابل للعكس بالكامل.',
  'machines.lock.reason': 'السبب',
  'machines.lock.confirm': 'إصدار LOCK',
  'machines.wipe.title': 'محو حالة الترخيص',
  'machines.wipe.subtitle': 'سيحذف التطبيق شهادته المحلية ورموزه المخزّنة وإعداداته — ثم يرفض التشغيل حتى إعادة التفعيل. بيانات التطبيق فقط؛ ليس مستندات المستخدم.',
  'machines.wipe.warning': 'هذا أصعب إجراء يمكن التراجع عنه مع عميل تبين أنه شرعي. اطلب رقابة مزدوجة ما لم يكن هناك سبب وجيه.',
  'machines.wipe.reason': 'السبب (مُسجّل)',
  'machines.wipe.dualControl': 'طلب موافقة مسؤول ثانٍ',
  'machines.wipe.confirm': 'إصدار WIPE_LICENSE',
  'machines.unlock': 'فتح',
  'machines.forceHeartbeat': 'فرض نبضة',
  'machines.escalation.flag': 'إشارة',
  'machines.escalation.warn': 'تحذير',
  'machines.escalation.lock': 'قفل',
  'machines.escalation.wipe': 'محو',
  'machines.escalation.ladder': 'سلم التصعيد',
  'machines.count': '{count} أجهزة',
  'audit.title': 'سجل التدقيق',
  'audit.subtitle': 'مسار ثابت وقابل للإلحاق فقط لكل تغيير حساس',
  'audit.col.time': 'الوقت',
  'audit.col.actor': 'الفاعل',
  'audit.col.action': 'الإجراء',
  'audit.col.target': 'الهدف',
  'audit.col.reason': 'السبب',
  'audit.filter.actor': 'الفاعل',
  'audit.filter.action': 'الإجراء',
  'audit.filter.dateRange': 'النطاق الزمني',
  'audit.export': 'تصدير مسار التدقيق',
  'audit.immutable': 'ثابت',
  'audit.immutable.desc': 'لا يُسمح بـ UPDATE أو DELETE على صفوف AuditLog من طبقة التطبيق.',
  'wallet.title': 'المحفظة والفوترة',
  'wallet.subtitle': 'Stripe (عملات ورقية) وNOWPayments (عملات مشفرة) يغذّيان نفس السجل',
  'wallet.balance': 'إجمالي الرصيد المودع',
  'wallet.addFunds': 'إضافة رصيد',
  'wallet.deposit': 'إيداع',
  'wallet.deposit.method.stripe': 'بطاقة (Stripe)',
  'wallet.deposit.method.nowpayments': 'عملات مشفرة (NOWPayments)',
  'wallet.deposit.coin': 'العملة',
  'wallet.deposit.amount': 'المبلغ (دولار)',
  'wallet.deposit.address': 'عنوان الإيداع',
  'wallet.deposit.scan': 'امسح للدفع',
  'wallet.deposit.confirmed': 'مؤكد',
  'wallet.deposit.pending': 'معلّق',
  'wallet.deposit.failed': 'فاشل',
  'wallet.transactions': 'المعاملات',
  'wallet.transactions.subtitle': 'سجل قابل للإلحاق فقط — الرصيد دائمًا المجموع المشتق',
  'wallet.col.time': 'الوقت',
  'wallet.col.type': 'النوع',
  'wallet.col.amount': 'المبلغ',
  'wallet.col.provider': 'المزوّد',
  'wallet.col.status': 'الحالة',
  'wallet.col.reference': 'المرجع',
  'wallet.type.deposit': 'إيداع',
  'wallet.type.withdrawal': 'سحب',
  'wallet.type.adjustment': 'تسوية',
  'wallet.type.refund': 'استرداد',
  'wallet.provider.stripe': 'Stripe',
  'wallet.provider.nowpayments': 'NOWPayments',
  'wallet.export': 'تصدير CSV',
  'wallet.ledger.note': 'ثبات السجل',
  'wallet.ledger.note.desc': 'balanceCents لا يتغير إلا ضمن نفس معاملة DB التي تُدرج WalletTransaction — لا يُكتب مباشرة.',
  'support.title': 'صندوق الدعم',
  'support.subtitle': 'المشاكل المُبلّغ عنها من العملاء وتقارير الأخطاء',
  'support.col.id': 'المعرّف',
  'support.col.subject': 'الموضوع',
  'support.col.customer': 'العميل',
  'support.col.status': 'الحالة',
  'support.col.priority': 'الأولوية',
  'support.col.updated': 'حُدّث',
  'support.new': 'تذكرة جديدة',
  'support.reply': 'رد',
  'support.escalate': 'تصعيد',
  'support.resolve': 'حل',
  'support.count': '{count} تذاكر',
  'settings.title': 'الإعدادات',
  'settings.subtitle': 'المؤسسة، السياسات، مفاتيح API، الويب هوك، والأمان',
  'settings.tab.organization': 'المؤسسة',
  'settings.tab.policies': 'السياسات',
  'settings.tab.apiKeys': 'مفاتيح API',
  'settings.tab.webhooks': 'الويب هوك',
  'settings.tab.security': 'الأمان',
  'settings.tab.i18n': 'التوطين',
  'settings.org.name': 'اسم المؤسسة',
  'settings.org.slug': 'الSlug',
  'settings.org.plan': 'الخطة',
  'settings.policies.title': 'سياسات الترخيص',
  'settings.policies.create': 'سياسة جديدة',
  'settings.policies.col.name': 'الاسم',
  'settings.policies.col.type': 'النوع',
  'settings.policies.col.duration': 'المدة',
  'settings.policies.col.seats': 'المقاعد',
  'settings.policies.col.heartbeat': 'النبضة',
  'settings.policies.col.grace': 'السماح',
  'settings.apiKeys.title': 'مفاتيح API',
  'settings.apiKeys.create': 'إنشاء مفتاح',
  'settings.apiKeys.warning': 'تُعرض المفاتيح مرة واحدة عند الإنشاء. خزّنها فورًا في مدير أسرار.',
  'settings.apiKeys.col.name': 'الاسم',
  'settings.apiKeys.col.prefix': 'البادئة',
  'settings.apiKeys.col.scopes': 'النطاقات',
  'settings.apiKeys.col.lastUsed': 'آخر استخدام',
  'settings.apiKeys.col.created': 'أُنشئ',
  'settings.apiKeys.col.actions': 'إجراءات',
  'settings.apiKeys.rotate': 'تدوير',
  'settings.apiKeys.revoke': 'إلغاء',
  'settings.webhooks.title': 'نقاط نهاية الويب هوك',
  'settings.webhooks.create': 'إضافة نقطة',
  'settings.webhooks.col.url': 'الرابط',
  'settings.webhooks.col.events': 'الأحداث',
  'settings.webhooks.col.status': 'الحالة',
  'settings.webhooks.col.secret': 'سر التوقيع',
  'settings.security.passkey': 'تسجيل الدخول بمفتاح المرور',
  'settings.security.totp': 'مصادق TOTP',
  'settings.security.backup': 'رموز احتياطية',
  'settings.security.passkey.desc': 'WebAuthn / FIDO2 مع التعبئة التلقائية — المسار الأساسي.',
  'settings.security.totp.desc': 'RFC 6238 مع سر مشفّر لكل مستخدم و10 رموز استرداد للاستخدام مرة واحدة.',
  'settings.security.backup.desc': 'مُجزّأة مثل كلمات المرور، للاستخدام مرة واحدة، تُدوّر عند الاستخدام.',
  'settings.security.enroll': 'تسجيل',
  'settings.security.recovery': 'عرض رموز الاسترداد',
  'settings.i18n.title': 'التدويل',
  'settings.i18n.subtitle': 'خمس لغات عند الإطلاق — العربية RTL كامل',
  'settings.i18n.active': 'اللغة النشطة',
  'settings.i18n.preview': 'معاينة',
  'settings.i18n.rtl': 'من اليمين لليسار',
  'settings.i18n.rtl.desc': 'العربية تقلب اتجاه التخطيط. الخصائص المنطقية في CSS تمنع الحاجة إلى نسخ مmirroir.',
  'common.duration.days': '{count} أيام',
  'common.duration.hours': '{count} ساعات',
  'common.duration.minutes': '{count} دقيقة',
  'common.duration.forever': 'دائم',
  'common.since': 'منذ',
  'common.ago': 'منذ',
  'common.justNow': 'الآن',
  'common.minutes': 'منذ {count} دقيقة',
  'common.hours': 'منذ {count} ساعة',
  'common.days': 'منذ {count} يوم',
  'common.weeks': 'منذ {count} أسبوع',
  'common.months': 'منذ {count} شهر',
};

// ------------------------------------------------------------------
// Russian (3-form pluralization)
// ------------------------------------------------------------------
const ru: TranslationCatalog = {
  'app.name': 'Aegis',
  'app.tagline': 'Лицензирование, права и аутентификация',
  'nav.dashboard': 'Панель',
  'nav.licenses': 'Лицензии',
  'nav.customers': 'Клиенты',
  'nav.machines': 'Устройства',
  'nav.audit': 'Журнал аудита',
  'nav.wallet': 'Кошелёк и биллинг',
  'nav.support': 'Поддержка',
  'nav.settings': 'Настройки',
  'nav.group.overview': 'Обзор',
  'nav.group.commerce': 'Коммерция',
  'nav.group.security': 'Безопасность',
  'nav.group.system': 'Система',
  'theme.toggle': 'Сменить тему',
  'theme.light': 'Светлая',
  'theme.dark': 'Тёмная',
  'theme.system': 'Системная',
  'locale.switch': 'Сменить язык',
  'login.title': 'Вход в Aegis',
  'login.subtitle': 'Используйте passkey для самого быстрого и защищённого от фишинга входа.',
  'login.email': 'Эл. почта',
  'login.password': 'Пароль',
  'login.continue': 'Продолжить',
  'login.passkey': 'Войти через passkey',
  'login.passkey.subtitle': 'Face ID, Touch ID, Windows Hello или ключ FIDO2.',
  'login.totp': 'Использовать 6-значный код',
  'login.totp.subtitle': 'Из приложения-аутентификатора.',
  'login.totp.placeholder': '000000',
  'login.backup': 'Использовать резервный код',
  'login.divider.or': 'или',
  'login.remember': 'Доверять этому устройству 30 дней',
  'login.forgot': 'Забыли пароль?',
  'login.demo': 'Демо — любой email и пароль подходят',
  'login.secure': 'AAL2 обязателен для Admin / Owner',
  'login.feature.passkey': 'Passkey приоритет',
  'login.feature.passkey.desc': 'WebAuthn / FIDO2 с условным автозаполнением',
  'login.feature.totp': 'Резерв TOTP',
  'login.feature.totp.desc': 'RFC 6238 + 10 одноразовых кодов',
  'login.feature.device': 'Device Grant',
  'login.feature.device.desc': 'OAuth 2.0 RFC 8628 для десктопных приложений',
  'login.feature.kms': 'Подпись через KMS',
  'login.feature.kms.desc': 'Ключи Ed25519 изолированы в отдельном модуле',
  'common.search': 'Поиск',
  'common.filter': 'Фильтр',
  'common.actions': 'Действия',
  'common.status': 'Статус',
  'common.created': 'Создано',
  'common.updated': 'Обновлено',
  'common.expires': 'Истекает',
  'common.customer': 'Клиент',
  'common.product': 'Продукт',
  'common.policy': 'Политика',
  'common.issued': 'Выдана',
  'common.cancel': 'Отмена',
  'common.confirm': 'Подтвердить',
  'common.save': 'Сохранить',
  'common.close': 'Закрыть',
  'common.export': 'Экспорт',
  'common.refresh': 'Обновить',
  'common.copy': 'Копировать',
  'common.copied': 'Скопировано',
  'common.next': 'Далее',
  'common.previous': 'Назад',
  'common.of': 'из',
  'common.results': 'результатов',
  'common.all': 'Все',
  'common.none': 'Нет',
  'common.yes': 'Да',
  'common.no': 'Нет',
  'common.enable': 'Включить',
  'common.disable': 'Отключить',
  'common.delete': 'Удалить',
  'common.view': 'Просмотр',
  'common.edit': 'Изменить',
  'common.detail': 'Подробности',
  'common.loadMore': 'Загрузить ещё',
  'common.loading': 'Загрузка…',
  'common.empty': 'Здесь пока пусто',
  'common.id': 'ID',
  'common.key': 'Ключ',
  'common.type': 'Тип',
  'common.plan': 'Тариф',
  'common.balance': 'Баланс',
  'common.amount': 'Сумма',
  'common.currency': 'Валюта',
  'common.date': 'Дата',
  'common.actor': 'Автор',
  'common.action': 'Действие',
  'common.target': 'Цель',
  'common.reason': 'Причина',
  'common.riskScore': 'Оценка риска',
  'common.machine': 'Устройство',
  'common.fingerprint': 'Отпечаток',
  'common.os': 'ОС',
  'common.version': 'Версия',
  'common.lastSeen': 'Последний раз',
  'common.activated': 'Активировано',
  'common.deactivated': 'Деактивировано',
  'common.heartbeat': 'Heartbeat',
  'common.grace': 'Льготный период',
  'common.entitlements': 'Права',
  'common.features': 'Функции',
  'common.seats': 'Места',
  'common.duration': 'Срок',
  'common.maxActivations': 'Макс. активаций',
  'status.active': 'Активна',
  'status.pending': 'Ожидает',
  'status.trial': 'Триал',
  'status.expired': 'Истекла',
  'status.suspended': 'Приостановлена',
  'status.revoked': 'Отозвана',
  'status.banned': 'Заблокирована',
  'status.normal': 'Норма',
  'status.warned': 'Предупреждение',
  'status.locked': 'Заблокировано',
  'status.wiped': 'Очищено',
  'status.confirmed': 'Подтверждено',
  'status.failed': 'Ошибка',
  'status.delivered': 'Доставлено',
  'status.acknowledged': 'Подтверждено',
  'status.open': 'Открыт',
  'status.resolved': 'Решён',
  'status.escalated': 'Эскалирован',
  'overview.title': 'Обзор',
  'overview.subtitle': 'Живой снимок вашего лицензионного портфеля',
  'overview.kpi.activeLicenses': 'Активные лицензии',
  'overview.kpi.mrr': 'MRR',
  'overview.kpi.machines': 'Активированные устройства',
  'overview.kpi.wallet': 'Балансы кошельков',
  'overview.kpi.delta.week': 'с прошлой неделей',
  'overview.kpi.delta.month': 'с прошлым месяцем',
  'overview.kpi.vsLastPeriod': 'с прошлым периодом',
  'overview.chart.mrr': 'Тренд MRR',
  'overview.chart.mrr.subtitle': 'За вычетом оттока и расширений (Stripe)',
  'overview.chart.activations': 'Активации',
  'overview.chart.activations.subtitle': 'Новые активации (последние 30 дней)',
  'overview.chart.geo': 'География',
  'overview.chart.geo.subtitle': 'Устройства по странам',
  'overview.chart.tamper': 'Сигналы вмешательства',
  'overview.chart.tamper.subtitle': 'Последние 14 дней',
  'overview.activity.title': 'Недавняя активность',
  'overview.activity.subtitle': 'Ключевые события журнала аудита',
  'overview.alerts.title': 'Оповещения безопасности',
  'overview.alerts.subtitle': 'Сигналы вмешательства и高风险 события',
  'overview.alerts.empty': 'Нет активных оповещений — всё чисто.',
  'overview.widgetGrid.hint': 'Перетаскивайте маркеры для изменения размера. Раскладка сохраняется для каждого пользователя.',
  'overview.widgetGrid.reset': 'Сбросить раскладку',
  'licenses.title': 'Лицензии',
  'licenses.subtitle': 'Ключи, конечный автомат и подписанные сертификаты',
  'licenses.issue': 'Выдать лицензию',
  'licenses.searchPlaceholder': 'Поиск по ключу, клиенту или продукту…',
  'licenses.filter.status': 'Статус',
  'licenses.filter.policy': 'Политика',
  'licenses.bulk.revoke': 'Отозвать выбранные',
  'licenses.bulk.extend': 'Продлить выбранные',
  'licenses.bulk.export': 'Экспорт CSV',
  'licenses.col.key': 'Ключ лицензии',
  'licenses.col.customer': 'Клиент',
  'licenses.col.product': 'Продукт',
  'licenses.col.status': 'Статус',
  'licenses.col.issuedAt': 'Выдана',
  'licenses.col.expiresAt': 'Истекает',
  'licenses.col.machines': 'Устройства',
  'licenses.col.actions': 'Действия',
  'licenses.detail.title': 'Детали лицензии',
  'licenses.detail.subtitle': 'Подписанный сертификат + привязка устройств',
  'licenses.detail.certificate': 'Подписанный сертификат (EdDSA / Ed25519)',
  'licenses.detail.certificate.subtitle': 'Проверяется локально SDK — без сетевого запроса.',
  'licenses.detail.copyCert': 'Копировать сертификат',
  'licenses.detail.verify': 'Проверить подпись',
  'licenses.detail.verified': 'Подпись верна — нагрузка подлинная',
  'licenses.detail.verifyFailed': 'Проверка подписи не удалась',
  'licenses.detail.machineList': 'Привязанные устройства',
  'licenses.detail.auditTrail': 'Журнал аудита',
  'licenses.detail.actions.revoke': 'Отозвать',
  'licenses.detail.actions.suspend': 'Приостановить',
  'licenses.detail.actions.extend': 'Продлить',
  'licenses.detail.actions.transfer': 'Передать',
  'licenses.detail.actions.refund': 'Возврат',
  'licenses.issueDialog.title': 'Выдать новую лицензию',
  'licenses.issueDialog.subtitle': 'Создаёт ключ, подписывает офлайн-сертификат и (опционально) списывает с кошелька.',
  'licenses.issueDialog.customer': 'Клиент',
  'licenses.issueDialog.product': 'Продукт',
  'licenses.issueDialog.policy': 'Политика',
  'licenses.issueDialog.duration': 'Срок (дней)',
  'licenses.issueDialog.seats': 'Макс. активаций (мест)',
  'licenses.issueDialog.entitlements': 'Права (JSON)',
  'licenses.issueDialog.success': 'Лицензия выдана, сертификат подписан',
  'licenses.extendDialog.title': 'Продлить лицензию',
  'licenses.extendDialog.days': 'Добавить дней',
  'licenses.revokeDialog.title': 'Отозвать лицензию',
  'licenses.revokeDialog.reason': 'Причина (в журнале)',
  'licenses.revokeDialog.confirm': 'Отозвать сейчас',
  'licenses.revokeDialog.warning': 'Отзыв вступает в силу при следующем heartbeat. Рассмотрите команду LOCK для мгновенной блокировки.',
  'licenses.count': '{count} лицензий',
  'customers.title': 'Клиенты',
  'customers.subtitle': 'Конечные пользователи с лицензиями, кошельками и Stripe',
  'customers.col.email': 'Эл. почта',
  'customers.col.name': 'Имя',
  'customers.col.plan': 'Тариф',
  'customers.col.licenses': 'Лицензии',
  'customers.col.wallet': 'Кошелёк',
  'customers.col.created': 'Регистрация',
  'customers.detail.wallet': 'Кошелёк',
  'customers.detail.licenses': 'Лицензии',
  'customers.detail.transactions': 'Транзакции',
  'customers.detail.impersonate': 'Войти как клиент',
  'customers.detail.impersonate.warning': 'Ограничено по времени и полностью журналируется',
  'customers.count': '{count} клиентов',
  'machines.title': 'Устройства',
  'machines.subtitle': 'Активированные устройства с сигналами и удалённым управлением',
  'machines.col.fingerprint': 'Отпечаток (sha256)',
  'machines.col.machine': 'Устройство',
  'machines.col.os': 'ОС',
  'machines.col.lastSeen': 'Последний раз',
  'machines.col.lockState': 'Состояние',
  'machines.col.actions': 'Действия',
  'machines.detail.title': 'Детали устройства',
  'machines.detail.commands': 'Ожидающие команды',
  'machines.detail.tamperSignals': 'Сигналы вмешательства',
  'machines.detail.commandHistory': 'История команд',
  'machines.lock.title': 'Заблокировать устройство',
  'machines.lock.subtitle': 'Приложение откажется запускаться (или перейдёт в режим чтения). Полностью обратимо.',
  'machines.lock.reason': 'Причина',
  'machines.lock.confirm': 'Команда LOCK',
  'machines.wipe.title': 'Очистить состояние лицензии',
  'machines.wipe.subtitle': 'Приложение удалит свой локальный сертификат, токены и конфиг — и откажется запускаться до повторной активации. Только данные приложения; не документы пользователя.',
  'machines.wipe.warning': 'Это самое сложное действие для отмены с клиентом, оказавшимся легитимным. Требуйте двойного контроля.',
  'machines.wipe.reason': 'Причина (в журнале)',
  'machines.wipe.dualControl': 'Требовать одобрения второго администратора',
  'machines.wipe.confirm': 'Команда WIPE_LICENSE',
  'machines.unlock': 'Разблокировать',
  'machines.forceHeartbeat': 'Принудительный heartbeat',
  'machines.escalation.flag': 'Сигнал',
  'machines.escalation.warn': 'Предупредить',
  'machines.escalation.lock': 'Заблокировать',
  'machines.escalation.wipe': 'Очистить',
  'machines.escalation.ladder': 'Лестница эскалации',
  'machines.count': '{count} устройств',
  'audit.title': 'Журнал аудита',
  'audit.subtitle': 'Неизменяемый, только добавление — след каждой чувствительной операции',
  'audit.col.time': 'Время',
  'audit.col.actor': 'Автор',
  'audit.col.action': 'Действие',
  'audit.col.target': 'Цель',
  'audit.col.reason': 'Причина',
  'audit.filter.actor': 'Автор',
  'audit.filter.action': 'Действие',
  'audit.filter.dateRange': 'Период',
  'audit.export': 'Экспорт журнала',
  'audit.immutable': 'Неизменяемый',
  'audit.immutable.desc': 'UPDATE и DELETE для строк AuditLog запрещены на уровне приложения.',
  'wallet.title': 'Кошелёк и биллинг',
  'wallet.subtitle': 'Stripe и NOWPayments питают один и тот же журнал',
  'wallet.balance': 'Общий баланс',
  'wallet.addFunds': 'Пополнить',
  'wallet.deposit': 'Депозит',
  'wallet.deposit.method.stripe': 'Карта (Stripe)',
  'wallet.deposit.method.nowpayments': 'Крипта (NOWPayments)',
  'wallet.deposit.coin': 'Монета',
  'wallet.deposit.amount': 'Сумма (USD)',
  'wallet.deposit.address': 'Адрес пополнения',
  'wallet.deposit.scan': 'Сканируйте для оплаты',
  'wallet.deposit.confirmed': 'Подтверждено',
  'wallet.deposit.pending': 'Ожидание',
  'wallet.deposit.failed': 'Ошибка',
  'wallet.transactions': 'Транзакции',
  'wallet.transactions.subtitle': 'Журнал только для добавления — баланс всегда производная сумма',
  'wallet.col.time': 'Время',
  'wallet.col.type': 'Тип',
  'wallet.col.amount': 'Сумма',
  'wallet.col.provider': 'Провайдер',
  'wallet.col.status': 'Статус',
  'wallet.col.reference': 'Референс',
  'wallet.type.deposit': 'Депозит',
  'wallet.type.withdrawal': 'Снятие',
  'wallet.type.adjustment': 'Корректировка',
  'wallet.type.refund': 'Возврат',
  'wallet.provider.stripe': 'Stripe',
  'wallet.provider.nowpayments': 'NOWPayments',
  'wallet.export': 'Экспорт CSV',
  'wallet.ledger.note': 'Инвариант журнала',
  'wallet.ledger.note.desc': 'balanceCents меняется только в той же транзакции БД, что и вставка WalletTransaction — никогда напрямую.',
  'support.title': 'Входящие поддержки',
  'support.subtitle': 'Обращения клиентов и баг-репорты',
  'support.col.id': 'ID',
  'support.col.subject': 'Тема',
  'support.col.customer': 'Клиент',
  'support.col.status': 'Статус',
  'support.col.priority': 'Приоритет',
  'support.col.updated': 'Обновлено',
  'support.new': 'Новый тикет',
  'support.reply': 'Ответить',
  'support.escalate': 'Эскалировать',
  'support.resolve': 'Решить',
  'support.count': '{count} тикетов',
  'settings.title': 'Настройки',
  'settings.subtitle': 'Организация, политики, ключи API, вебхуки и безопасность',
  'settings.tab.organization': 'Организация',
  'settings.tab.policies': 'Политики',
  'settings.tab.apiKeys': 'Ключи API',
  'settings.tab.webhooks': 'Вебхуки',
  'settings.tab.security': 'Безопасность',
  'settings.tab.i18n': 'Локализация',
  'settings.org.name': 'Название организации',
  'settings.org.slug': 'Slug',
  'settings.org.plan': 'Тариф',
  'settings.policies.title': 'Лицензионные политики',
  'settings.policies.create': 'Новая политика',
  'settings.policies.col.name': 'Название',
  'settings.policies.col.type': 'Тип',
  'settings.policies.col.duration': 'Срок',
  'settings.policies.col.seats': 'Места',
  'settings.policies.col.heartbeat': 'Heartbeat',
  'settings.policies.col.grace': 'Грейс',
  'settings.apiKeys.title': 'Ключи API',
  'settings.apiKeys.create': 'Создать ключ',
  'settings.apiKeys.warning': 'Ключи показываются один раз. Сохраните в менеджере секретов.',
  'settings.apiKeys.col.name': 'Название',
  'settings.apiKeys.col.prefix': 'Префикс',
  'settings.apiKeys.col.scopes': 'Скоупы',
  'settings.apiKeys.col.lastUsed': 'Последнее использование',
  'settings.apiKeys.col.created': 'Создан',
  'settings.apiKeys.col.actions': 'Действия',
  'settings.apiKeys.rotate': 'Ротация',
  'settings.apiKeys.revoke': 'Отозвать',
  'settings.webhooks.title': 'Вебхуки',
  'settings.webhooks.create': 'Добавить endpoint',
  'settings.webhooks.col.url': 'URL',
  'settings.webhooks.col.events': 'События',
  'settings.webhooks.col.status': 'Статус',
  'settings.webhooks.col.secret': 'Секрет',
  'settings.security.passkey': 'Вход по passkey',
  'settings.security.totp': 'TOTP-аутентификатор',
  'settings.security.backup': 'Резервные коды',
  'settings.security.passkey.desc': 'WebAuthn / FIDO2 с условным автозаполнением — основной путь.',
  'settings.security.totp.desc': 'RFC 6238 с зашифрованным секретом и 10 одноразовыми кодами.',
  'settings.security.backup.desc': 'Хэшируются как пароли, одноразовые, ротация при использовании.',
  'settings.security.enroll': 'Подключить',
  'settings.security.recovery': 'Показать коды восстановления',
  'settings.i18n.title': 'Интернационализация',
  'settings.i18n.subtitle': 'Пять локалей — арабский с полным RTL',
  'settings.i18n.active': 'Активная локаль',
  'settings.i18n.preview': 'Превью',
  'settings.i18n.rtl': 'Справа налево',
  'settings.i18n.rtl.desc': 'Арабский меняет направление. Логические свойства CSS исключают ручное зеркалирование.',
  'common.duration.days': '{count} дней',
  'common.duration.hours': '{count} часов',
  'common.duration.minutes': '{count} мин',
  'common.duration.forever': 'Бессрочно',
  'common.since': 'с',
  'common.ago': 'назад',
  'common.justNow': 'только что',
  'common.minutes': '{count} минут назад',
  'common.hours': '{count} часов назад',
  'common.days': '{count} дней назад',
  'common.weeks': '{count} недель назад',
  'common.months': '{count} месяцев назад',
};

// ------------------------------------------------------------------
// Chinese Simplified
// ------------------------------------------------------------------
const zhHans: TranslationCatalog = {
  'app.name': 'Aegis',
  'app.tagline': '授权、权益与身份认证',
  'nav.dashboard': '仪表盘',
  'nav.licenses': '许可证',
  'nav.customers': '客户',
  'nav.machines': '设备',
  'nav.audit': '审计日志',
  'nav.wallet': '钱包与账单',
  'nav.support': '支持',
  'nav.settings': '设置',
  'nav.group.overview': '概览',
  'nav.group.commerce': '商务',
  'nav.group.security': '安全',
  'nav.group.system': '系统',
  'theme.toggle': '切换主题',
  'theme.light': '浅色',
  'theme.dark': '深色',
  'theme.system': '跟随系统',
  'locale.switch': '切换语言',
  'login.title': '登录 Aegis',
  'login.subtitle': '使用通行密钥获得最快、抗钓鱼的登录体验。',
  'login.email': '邮箱',
  'login.password': '密码',
  'login.continue': '继续',
  'login.passkey': '使用通行密钥继续',
  'login.passkey.subtitle': 'Face ID、Touch ID、Windows Hello 或 FIDO2 安全密钥。',
  'login.totp': '使用 6 位验证码',
  'login.totp.subtitle': '来自验证器应用。',
  'login.totp.placeholder': '000000',
  'login.backup': '使用恢复码',
  'login.divider.or': '或',
  'login.remember': '信任此设备 30 天',
  'login.forgot': '忘记密码？',
  'login.demo': '演示版 — 任意邮箱 + 密码即可登录',
  'login.secure': 'Admin / Owner 要求 AAL2',
  'login.feature.passkey': '通行密钥优先',
  'login.feature.passkey.desc': 'WebAuthn / FIDO2 支持条件式自动填充',
  'login.feature.totp': 'TOTP 兜底',
  'login.feature.totp.desc': 'RFC 6238 + 10 个一次性恢复码',
  'login.feature.device': '设备授权',
  'login.feature.device.desc': 'OAuth 2.0 RFC 8628 桌面应用流程',
  'login.feature.kms': 'KMS 托管签名',
  'login.feature.kms.desc': 'Ed25519 密钥隔离在专用模块',
  'common.search': '搜索',
  'common.filter': '筛选',
  'common.actions': '操作',
  'common.status': '状态',
  'common.created': '创建于',
  'common.updated': '更新于',
  'common.expires': '到期',
  'common.customer': '客户',
  'common.product': '产品',
  'common.policy': '策略',
  'common.issued': '签发',
  'common.cancel': '取消',
  'common.confirm': '确认',
  'common.save': '保存',
  'common.close': '关闭',
  'common.export': '导出',
  'common.refresh': '刷新',
  'common.copy': '复制',
  'common.copied': '已复制',
  'common.next': '下一页',
  'common.previous': '上一页',
  'common.of': '/',
  'common.results': '条结果',
  'common.all': '全部',
  'common.none': '无',
  'common.yes': '是',
  'common.no': '否',
  'common.enable': '启用',
  'common.disable': '禁用',
  'common.delete': '删除',
  'common.view': '查看',
  'common.edit': '编辑',
  'common.detail': '详情',
  'common.loadMore': '加载更多',
  'common.loading': '加载中…',
  'common.empty': '暂无数据',
  'common.id': 'ID',
  'common.key': '密钥',
  'common.type': '类型',
  'common.plan': '套餐',
  'common.balance': '余额',
  'common.amount': '金额',
  'common.currency': '币种',
  'common.date': '日期',
  'common.actor': '操作者',
  'common.action': '操作',
  'common.target': '目标',
  'common.reason': '原因',
  'common.riskScore': '风险评分',
  'common.machine': '设备',
  'common.fingerprint': '指纹',
  'common.os': '系统',
  'common.version': '版本',
  'common.lastSeen': '最近活跃',
  'common.activated': '已激活',
  'common.deactivated': '已停用',
  'common.heartbeat': '心跳',
  'common.grace': '宽限期',
  'common.entitlements': '权益',
  'common.features': '功能',
  'common.seats': '席位',
  'common.duration': '时长',
  'common.maxActivations': '最大激活数',
  'status.active': '活跃',
  'status.pending': '待处理',
  'status.trial': '试用',
  'status.expired': '已过期',
  'status.suspended': '已暂停',
  'status.revoked': '已吊销',
  'status.banned': '已封禁',
  'status.normal': '正常',
  'status.warned': '已警告',
  'status.locked': '已锁定',
  'status.wiped': '已擦除',
  'status.confirmed': '已确认',
  'status.failed': '失败',
  'status.delivered': '已送达',
  'status.acknowledged': '已确认',
  'status.open': '待处理',
  'status.resolved': '已解决',
  'status.escalated': '已升级',
  'overview.title': '概览',
  'overview.subtitle': '许可证资产的实时快照',
  'overview.kpi.activeLicenses': '活跃许可证',
  'overview.kpi.mrr': '月度经常性收入',
  'overview.kpi.machines': '已激活设备',
  'overview.kpi.wallet': '钱包总余额',
  'overview.kpi.delta.week': '较上周',
  'overview.kpi.delta.month': '较上月',
  'overview.kpi.vsLastPeriod': '较上期',
  'overview.chart.mrr': 'MRR 趋势',
  'overview.chart.mrr.subtitle': '净流失与扩展（Stripe）',
  'overview.chart.activations': '激活趋势',
  'overview.chart.activations.subtitle': '最近 30 天日激活量',
  'overview.chart.geo': '地理分布',
  'overview.chart.geo.subtitle': '按国家统计的激活设备',
  'overview.chart.tamper': '篡改信号',
  'overview.chart.tamper.subtitle': '最近 14 天 — 每台设备的风险评分',
  'overview.activity.title': '最近活动',
  'overview.activity.subtitle': '审计日志精选',
  'overview.alerts.title': '安全告警',
  'overview.alerts.subtitle': '篡改信号与高风险事件',
  'overview.alerts.empty': '暂无活跃告警 — 一切正常。',
  'overview.widgetGrid.hint': '拖动手柄调整大小。布局按用户保存。',
  'overview.widgetGrid.reset': '重置布局',
  'licenses.title': '许可证',
  'licenses.subtitle': '已签发的密钥、状态机与签名证书',
  'licenses.issue': '签发许可证',
  'licenses.searchPlaceholder': '按密钥、客户或产品搜索…',
  'licenses.filter.status': '状态',
  'licenses.filter.policy': '策略',
  'licenses.bulk.revoke': '吊销所选',
  'licenses.bulk.extend': '延长所选',
  'licenses.bulk.export': '导出 CSV',
  'licenses.col.key': '许可证密钥',
  'licenses.col.customer': '客户',
  'licenses.col.product': '产品',
  'licenses.col.status': '状态',
  'licenses.col.issuedAt': '签发',
  'licenses.col.expiresAt': '到期',
  'licenses.col.machines': '设备',
  'licenses.col.actions': '操作',
  'licenses.detail.title': '许可证详情',
  'licenses.detail.subtitle': '签名证书 + 设备绑定',
  'licenses.detail.certificate': '签名证书（EdDSA / Ed25519）',
  'licenses.detail.certificate.subtitle': '由 SDK 本地验证 — 无需网络往返。',
  'licenses.detail.copyCert': '复制证书',
  'licenses.detail.verify': '验证签名',
  'licenses.detail.verified': '签名验证通过 — 载荷可信',
  'licenses.detail.verifyFailed': '签名验证失败',
  'licenses.detail.machineList': '绑定设备',
  'licenses.detail.auditTrail': '审计轨迹',
  'licenses.detail.actions.revoke': '吊销',
  'licenses.detail.actions.suspend': '暂停',
  'licenses.detail.actions.extend': '延长',
  'licenses.detail.actions.transfer': '转移',
  'licenses.detail.actions.refund': '退款',
  'licenses.issueDialog.title': '签发新许可证',
  'licenses.issueDialog.subtitle': '生成密钥、签名离线证书，并（可选）从钱包扣款。',
  'licenses.issueDialog.customer': '客户',
  'licenses.issueDialog.product': '产品',
  'licenses.issueDialog.policy': '策略',
  'licenses.issueDialog.duration': '时长（天）',
  'licenses.issueDialog.seats': '最大激活数（席位）',
  'licenses.issueDialog.entitlements': '权益（JSON）',
  'licenses.issueDialog.success': '许可证已签发，证书已签名',
  'licenses.extendDialog.title': '延长许可证',
  'licenses.extendDialog.days': '增加天数',
  'licenses.revokeDialog.title': '吊销许可证',
  'licenses.revokeDialog.reason': '原因（记入审计）',
  'licenses.revokeDialog.confirm': '立即吊销',
  'licenses.revokeDialog.warning': '吊销将在设备下次心跳时生效。如需立即生效，请先下发 LOCK 命令。',
  'licenses.count': '{count} 个许可证',
  'customers.title': '客户',
  'customers.subtitle': '持有许可证、钱包与 Stripe 关联的终端用户',
  'customers.col.email': '邮箱',
  'customers.col.name': '姓名',
  'customers.col.plan': '套餐',
  'customers.col.licenses': '许可证',
  'customers.col.wallet': '钱包',
  'customers.col.created': '注册',
  'customers.detail.wallet': '钱包',
  'customers.detail.licenses': '许可证',
  'customers.detail.transactions': '交易',
  'customers.detail.impersonate': '以客户身份查看',
  'customers.detail.impersonate.warning': '限时且完整记录审计',
  'customers.count': '{count} 个客户',
  'machines.title': '设备',
  'machines.subtitle': '已激活设备、篡改信号与远程命令权限',
  'machines.col.fingerprint': '指纹（sha256）',
  'machines.col.machine': '设备',
  'machines.col.os': '系统',
  'machines.col.lastSeen': '最近活跃',
  'machines.col.lockState': '锁定状态',
  'machines.col.actions': '操作',
  'machines.detail.title': '设备详情',
  'machines.detail.commands': '待执行命令',
  'machines.detail.tamperSignals': '篡改信号',
  'machines.detail.commandHistory': '命令历史',
  'machines.lock.title': '锁定此设备',
  'machines.lock.subtitle': '应用将拒绝启动（或进入只读模式）。完全可逆。',
  'machines.lock.reason': '原因',
  'machines.lock.confirm': '下发 LOCK',
  'machines.wipe.title': '擦除许可证状态',
  'machines.wipe.subtitle': '应用将删除自身的本地证书、缓存令牌与配置，并拒绝启动直到重新激活。仅限应用自身沙箱数据；不会触碰用户文档。',
  'machines.wipe.warning': '这是最难向被误判的客户撤回的操作。除非有充分理由，否则要求双重控制。',
  'machines.wipe.reason': '原因（记入审计）',
  'machines.wipe.dualControl': '要求第二位管理员批准',
  'machines.wipe.confirm': '下发 WIPE_LICENSE',
  'machines.unlock': '解锁',
  'machines.forceHeartbeat': '强制心跳',
  'machines.escalation.flag': '标记',
  'machines.escalation.warn': '警告',
  'machines.escalation.lock': '锁定',
  'machines.escalation.wipe': '擦除',
  'machines.escalation.ladder': '升级阶梯',
  'machines.count': '{count} 台设备',
  'audit.title': '审计日志',
  'audit.subtitle': '不可变、仅追加的敏感操作轨迹',
  'audit.col.time': '时间',
  'audit.col.actor': '操作者',
  'audit.col.action': '操作',
  'audit.col.target': '目标',
  'audit.col.reason': '原因',
  'audit.filter.actor': '操作者',
  'audit.filter.action': '操作',
  'audit.filter.dateRange': '时间范围',
  'audit.export': '导出审计轨迹',
  'audit.immutable': '不可变',
  'audit.immutable.desc': '应用层禁止对 AuditLog 行执行 UPDATE 或 DELETE。',
  'wallet.title': '钱包与账单',
  'wallet.subtitle': 'Stripe（法币）与 NOWPayments（加密）共用同一账本',
  'wallet.balance': '托管总余额',
  'wallet.addFunds': '充值',
  'wallet.deposit': '充值',
  'wallet.deposit.method.stripe': '银行卡（Stripe）',
  'wallet.deposit.method.nowpayments': '加密货币（NOWPayments）',
  'wallet.deposit.coin': '币种',
  'wallet.deposit.amount': '金额（USD）',
  'wallet.deposit.address': '充值地址',
  'wallet.deposit.scan': '扫码支付',
  'wallet.deposit.confirmed': '已确认',
  'wallet.deposit.pending': '处理中',
  'wallet.deposit.failed': '失败',
  'wallet.transactions': '交易记录',
  'wallet.transactions.subtitle': '仅追加账本 — 余额始终为派生求和',
  'wallet.col.time': '时间',
  'wallet.col.type': '类型',
  'wallet.col.amount': '金额',
  'wallet.col.provider': '渠道',
  'wallet.col.status': '状态',
  'wallet.col.reference': '参考号',
  'wallet.type.deposit': '充值',
  'wallet.type.withdrawal': '提现',
  'wallet.type.adjustment': '调整',
  'wallet.type.refund': '退款',
  'wallet.provider.stripe': 'Stripe',
  'wallet.provider.nowpayments': 'NOWPayments',
  'wallet.export': '导出 CSV',
  'wallet.ledger.note': '账本不变量',
  'wallet.ledger.note.desc': 'balanceCents 仅在与 WalletTransaction 插入相同的数据库事务内变更 — 永不直接写入。',
  'support.title': '支持收件箱',
  'support.subtitle': '客户反馈与产品内 bug 报告',
  'support.col.id': 'ID',
  'support.col.subject': '主题',
  'support.col.customer': '客户',
  'support.col.status': '状态',
  'support.col.priority': '优先级',
  'support.col.updated': '更新',
  'support.new': '新建工单',
  'support.reply': '回复',
  'support.escalate': '升级',
  'support.resolve': '解决',
  'support.count': '{count} 个工单',
  'settings.title': '设置',
  'settings.subtitle': '组织、策略、API 密钥、Webhook 与安全态势',
  'settings.tab.organization': '组织',
  'settings.tab.policies': '策略',
  'settings.tab.apiKeys': 'API 密钥',
  'settings.tab.webhooks': 'Webhook',
  'settings.tab.security': '安全',
  'settings.tab.i18n': '本地化',
  'settings.org.name': '组织名称',
  'settings.org.slug': 'Slug',
  'settings.org.plan': '套餐',
  'settings.policies.title': '许可证策略',
  'settings.policies.create': '新建策略',
  'settings.policies.col.name': '名称',
  'settings.policies.col.type': '类型',
  'settings.policies.col.duration': '时长',
  'settings.policies.col.seats': '席位',
  'settings.policies.col.heartbeat': '心跳',
  'settings.policies.col.grace': '宽限',
  'settings.apiKeys.title': 'API 密钥',
  'settings.apiKeys.create': '创建 API 密钥',
  'settings.apiKeys.warning': '密钥仅在创建时显示一次。请立即存入密钥管理器。',
  'settings.apiKeys.col.name': '名称',
  'settings.apiKeys.col.prefix': '前缀',
  'settings.apiKeys.col.scopes': '权限范围',
  'settings.apiKeys.col.lastUsed': '最近使用',
  'settings.apiKeys.col.created': '创建于',
  'settings.apiKeys.col.actions': '操作',
  'settings.apiKeys.rotate': '轮换',
  'settings.apiKeys.revoke': '吊销',
  'settings.webhooks.title': 'Webhook 端点',
  'settings.webhooks.create': '添加端点',
  'settings.webhooks.col.url': 'URL',
  'settings.webhooks.col.events': '事件',
  'settings.webhooks.col.status': '状态',
  'settings.webhooks.col.secret': '签名密钥',
  'settings.security.passkey': '通行密钥登录',
  'settings.security.totp': 'TOTP 验证器',
  'settings.security.backup': '恢复码',
  'settings.security.passkey.desc': 'WebAuthn / FIDO2 + 条件式自动填充 — 主登录路径。',
  'settings.security.totp.desc': 'RFC 6238，按用户加密的密钥 + 10 个一次性恢复码。',
  'settings.security.backup.desc': '与密码同等哈希，一次性，使用后轮换。',
  'settings.security.enroll': '注册',
  'settings.security.recovery': '查看恢复码',
  'settings.i18n.title': '国际化',
  'settings.i18n.subtitle': '上线五种语言 — 阿拉伯语为完整 RTL',
  'settings.i18n.active': '当前语言',
  'settings.i18n.preview': '预览',
  'settings.i18n.rtl': '从右到左',
  'settings.i18n.rtl.desc': '阿拉伯语翻转布局方向。CSS 逻辑属性确保无需手工镜像组件。',
  'common.duration.days': '{count} 天',
  'common.duration.hours': '{count} 小时',
  'common.duration.minutes': '{count} 分钟',
  'common.duration.forever': '永久',
  'common.since': '自',
  'common.ago': '前',
  'common.justNow': '刚刚',
  'common.minutes': '{count} 分钟前',
  'common.hours': '{count} 小时前',
  'common.days': '{count} 天前',
  'common.weeks': '{count} 周前',
  'common.months': '{count} 个月前',
};

export const translations: Record<Locale, TranslationCatalog> = {
  en,
  fr,
  ar,
  ru,
  'zh-Hans': zhHans,
};
