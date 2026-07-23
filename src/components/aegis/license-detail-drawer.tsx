'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Copy,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Ban,
  Pause,
  RefreshCw,
  Send,
  Loader2,
  Cpu,
  ScrollText,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useLicenses, useCustomers, useProducts, usePolicies, useMachines, useAuditLogs } from '@/lib/hooks';
import { type Machine } from '@/lib/mock-data';
import { LicenseStatusBadge, MachineLockBadge } from './status-badges';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatDate, formatDateTime, truncateMiddle, maskKey } from '@/lib/format';
import { toast } from 'sonner';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { LicenseActionDialog } from './license-action-dialog';

export function LicenseDetailDrawer({
  licenseId,
  onClose,
}: {
  licenseId: string | null;
  onClose: () => void;
}) {
  const { data: licensesData } = useLicenses();
  const licenses = licensesData?.items ?? [];
  const { data: customersData } = useCustomers();
  const customers = customersData?.items ?? [];
  const { data: productsData } = useProducts();
  const products = productsData?.items ?? [];
  const { data: policiesData } = usePolicies();
  const policies = policiesData?.items ?? [];
  const { data: machinesData } = useMachines();
  const machines = machinesData?.items ?? [];
  const { data: auditData } = useAuditLogs();
  const auditLogs = auditData?.items ?? [];

  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState<null | 'ok' | 'fail'>(null);
  const [actionMode, setActionMode] = useState<'renew' | 'transfer' | 'upgrade' | null>(null);

  const license = licenseId ? licenses.find((l) => l.id === licenseId) : null;

  function handleVerify() {
    if (!license) return;
    setVerifying(true);
    setVerified(null);
    // Demo — real impl uses @noble/ed25519 to verify the EdDSA signature against the embedded public key.
    setTimeout(() => {
      setVerifying(false);
      // The mock BANNED license has a deliberately broken cert.
      const ok = license.status !== 'BANNED';
      setVerified(ok ? 'ok' : 'fail');
      if (ok) toast.success(t('licenses.detail.verified'));
      else toast.error(t('licenses.detail.verifyFailed'));
    }, 1100);
  }

  return (
    <>
    <Sheet open={!!licenseId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-2xl p-0 bg-[var(--canvas)] border-s border-[var(--border)]"
      >
        <AnimatePresence>
          {license && (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
              className="h-full flex flex-col"
            >
              <SheetHeader className="px-6 pt-6 pb-4 border-b border-[var(--border)]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <SheetTitle className="font-display font-bold text-xl">{t('licenses.detail.title')}</SheetTitle>
                    <SheetDescription>{t('licenses.detail.subtitle')}</SheetDescription>
                  </div>
                  <LicenseStatusBadge status={license.status} />
                </div>
                {/* Per §6.1: "shared-element transitions between a license list row
                    and its detail view" — layoutId connects this to the table row. */}
                <motion.div
                  layoutId={`license-key-${license.id}`}
                  className="font-mono text-lg tracking-wider mt-3 select-all"
                  transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 30 }}
                >
                  {license.key}
                </motion.div>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto scroll-soft px-6 py-5 space-y-6">
                {/* Customer / product / policy */}
                <Section title={t('common.detail')}>
                  <Grid>
                    <Field label={t('common.customer')}>
                      {(() => {
                        const c = customers.find((c) => c.id === license.customerId);
                        return c ? (
                          <div className="flex items-center gap-2">
                            <span>{c.countryFlag}</span>
                            <div>
                              <div className="font-medium text-sm">{c.name}</div>
                              <div className="text-xs text-[var(--muted-foreground)]">{c.email}</div>
                            </div>
                          </div>
                        ) : '—';
                      })()}
                    </Field>
                    <Field label={t('common.product')}>
                      {products.find((p) => p.id === license.productId)?.name ?? '—'}
                    </Field>
                    <Field label={t('common.policy')}>
                      {policies.find((p) => p.id === license.policyId)?.name ?? '—'}
                    </Field>
                    <Field label={t('common.issued')}>
                      <span className="tnum">{formatDate(license.issuedAt, locale)}</span>
                    </Field>
                    <Field label={t('common.expires')}>
                      {license.expiresAt ? (
                        <span className="tnum">{formatDate(license.expiresAt, locale)}</span>
                      ) : (
                        t('common.duration.forever')
                      )}
                    </Field>
                    <Field label={t('common.entitlements')}>
                      <div className="flex flex-wrap gap-1">
                        {license.entitlements.features?.map((f) => (
                          <Badge key={f} variant="outline" className="rounded-full font-normal text-xs">{f}</Badge>
                        ))}
                        {license.entitlements.seats !== undefined && (
                          <Badge variant="outline" className="rounded-full font-normal text-xs">
                            {license.entitlements.seats} {t('common.seats').toLowerCase()}
                          </Badge>
                        )}
                      </div>
                    </Field>
                  </Grid>
                </Section>

                {/* Signed certificate */}
                <Section
                  title={t('licenses.detail.certificate')}
                  subtitle={t('licenses.detail.certificate.subtitle')}
                  icon={ShieldCheck}
                  action={
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-full gap-2"
                        onClick={() => {
                          navigator.clipboard?.writeText(license.certificate);
                          toast.success(t('common.copied'));
                        }}
                      >
                        <Copy className="size-3.5" />
                        <span className="hidden sm:inline">{t('licenses.detail.copyCert')}</span>
                      </Button>
                      <Button
                        size="sm"
                        className="rounded-full gap-2"
                        onClick={handleVerify}
                        disabled={verifying}
                      >
                        {verifying ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : verified === 'ok' ? (
                          <ShieldCheck className="size-3.5" />
                        ) : verified === 'fail' ? (
                          <ShieldAlert className="size-3.5" />
                        ) : (
                          <ShieldCheck className="size-3.5" />
                        )}
                        {t('licenses.detail.verify')}
                      </Button>
                    </div>
                  }
                >
                  <div
                    className={cn(
                      'rounded-2xl p-4 font-mono text-xs leading-relaxed break-all max-h-48 overflow-y-auto scroll-soft',
                      verified === 'ok' && 'bg-[color-mix(in_oklch,var(--success)_10%,transparent)] border border-[color-mix(in_oklch,var(--success)_30%,transparent)]',
                      verified === 'fail' && 'bg-[color-mix(in_oklch,var(--destructive)_10%,transparent)] border border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]',
                      (verified === null) && 'bg-[var(--muted)] border border-[var(--border)]'
                    )}
                  >
                    {license.certificate}
                  </div>
                  <div className="mt-3 text-xs text-[var(--muted-foreground)]">
                    {verified === 'ok' && <span className="text-[var(--success)]">✓ {t('licenses.detail.verified')}</span>}
                    {verified === 'fail' && <span className="text-[var(--destructive)]">⚠ {t('licenses.detail.verifyFailed')}</span>}
                    {verified === null && <>alg: EdDSA · crv: Ed25519 · iss: api.aegis.demo.io</>}
                  </div>
                </Section>

                {/* Bound machines */}
                <Section
                  title={t('licenses.detail.machineList')}
                  icon={Cpu}
                  subtitle={`${machines.filter((m) => m.licenseId === license.id).length} ${t('common.machine').toLowerCase()}`}
                >
                  <ul className="space-y-2">
                    {machines.filter((m) => m.licenseId === license.id).map((m: Machine) => (
                      <li key={m.id} className="flex items-center gap-3 rounded-2xl p-3 bg-[var(--muted)]/50">
                        <MachineLockBadge state={m.lockState} />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium truncate">{m.name}</div>
                          <div className="text-xs text-[var(--muted-foreground)] font-mono truncate">
                            {maskKey(m.fingerprint, 12)}
                          </div>
                        </div>
                        <div className="text-end text-xs text-[var(--muted-foreground)] tnum">
                          <div>{m.os}</div>
                          <div>{formatDateTime(m.lastSeenAt, locale)}</div>
                        </div>
                      </li>
                    ))}
                    {machines.filter((m) => m.licenseId === license.id).length === 0 && (
                      <li className="text-sm text-[var(--muted-foreground)] py-3 text-center">
                        {t('common.empty')}
                      </li>
                    )}
                  </ul>
                </Section>

                {/* Audit trail */}
                <Section title={t('licenses.detail.auditTrail')} icon={ScrollText}>
                  <ul className="space-y-2">
                    {auditLogs.filter((a) => a.targetType === 'License' && a.targetId === license.id).map((log) => (
                      <li key={log.id} className="flex items-start gap-3 text-sm">
                        <span className="text-xs tnum text-[var(--muted-foreground)] mt-0.5 shrink-0">
                          {formatRelative(log.createdAt, locale)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div>
                            <span className="font-medium">{log.actor}</span>{' '}
                            <code className="text-xs bg-[var(--accent)] text-[var(--accent-foreground)] px-1.5 py-0.5 rounded-md">
                              {log.action}
                            </code>
                          </div>
                          {log.metadata?.reason && (
                            <div className="text-xs text-[var(--muted-foreground)]">{String(log.metadata.reason)}</div>
                          )}
                        </div>
                      </li>
                    ))}
                    {auditLogs.filter((a) => a.targetType === 'License' && a.targetId === license.id).length === 0 && (
                      <li className="text-sm text-[var(--muted-foreground)] py-3 text-center">
                        {t('common.empty')}
                      </li>
                    )}
                  </ul>
                </Section>
              </div>

              {/* Footer actions */}
              <div className="border-t border-[var(--border)] px-6 py-4 flex flex-wrap items-center gap-2 bg-[var(--surface)]">
                <Button variant="outline" size="sm" className="rounded-full gap-2" onClick={() => setActionMode('renew')}>
                  <Clock className="size-3.5" /> {t('licenses.detail.actions.extend')}
                </Button>
                <Button variant="outline" size="sm" className="rounded-full gap-2" onClick={() => setActionMode('transfer')}>
                  <Send className="size-3.5 flip-rtl" /> {t('licenses.detail.actions.transfer')}
                </Button>
                <Button variant="outline" size="sm" className="rounded-full gap-2" onClick={() => setActionMode('upgrade')}>
                  <RefreshCw className="size-3.5" /> {t('licenses.detail.actions.refund')}
                </Button>
                <div className="flex-1" />
                <Button variant="outline" size="sm" className="rounded-full gap-2 text-[var(--warning)] border-[color-mix(in_oklch,var(--warning)_40%,transparent)]">
                  <Pause className="size-3.5" /> {t('licenses.detail.actions.suspend')}
                </Button>
                <Button variant="destructive" size="sm" className="rounded-full gap-2">
                  <Ban className="size-3.5" /> {t('licenses.detail.actions.revoke')}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </SheetContent>
      </Sheet>

      {/* License action dialog — renew / transfer / upgrade-downgrade */}
      {license && actionMode && (
        <LicenseActionDialog
          open={!!actionMode}
          onOpenChange={(o) => !o && setActionMode(null)}
          license={license}
          mode={actionMode}
        />
      )}
    </>
  );
}

function Section({
  title,
  subtitle,
  icon: Icon,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section>
      <header className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {Icon && (
            <div className="size-7 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center">
              <Icon className="size-3.5" />
            </div>
          )}
          <div>
            <h3 className="font-semibold text-sm leading-tight">{title}</h3>
            {subtitle && <p className="text-xs text-[var(--muted-foreground)]">{subtitle}</p>}
          </div>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-4">{children}</div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] mb-1">{label}</div>
      <div className="text-sm">{children}</div>
    </div>
  );
}

// Local relative formatter to avoid pulling date-fns in the drawer; matches lib/format.
function formatRelative(date: string, locale: string) {
  const d = new Date(date);
  const now = Date.now();
  const diffMin = Math.round((now - d.getTime()) / 60000);
  const diffHr = Math.round((now - d.getTime()) / 3_600_000);
  const diffDay = Math.round((now - d.getTime()) / 86_400_000);
  if (Math.abs(diffMin) < 1) return 'just now';
  if (Math.abs(diffMin) < 60) return `${diffMin}m`;
  if (Math.abs(diffHr) < 24) return `${diffHr}h`;
  if (Math.abs(diffDay) < 7) return `${diffDay}d`;
  return formatDate(d, locale as never);
}
