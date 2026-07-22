'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Search,
  Filter,
  Download,
  Upload,
  Eye,
  MoreHorizontal,
  Ban,
  Pause,
  Clock,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useAppStore } from '@/stores/app-store';
import {
  licenses,
  customers,
  products,
  policies,
  type License,
  type LicenseStatus,
} from '@/lib/mock-data';
import { LicenseStatusBadge } from './status-badges';
import { formatDate } from '@/lib/format';
import type { TranslationKey } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { LicenseDetailDrawer } from './license-detail-drawer';
import { IssueLicenseDialog } from './issue-license-dialog';
import { BulkImportDialog } from './bulk-import-dialog';
import { BulkActionBar, useLicenseBulkActions } from './bulk-action-bar';
import { Checkbox } from '@/components/ui/checkbox';
import { toastSuccess, toastWithUndo } from './toast';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const PAGE_SIZE = 8;

const STATUS_KEY: Record<LicenseStatus, TranslationKey> = {
  ACTIVE: 'status.active',
  TRIAL: 'status.trial',
  PENDING: 'status.pending',
  EXPIRED: 'status.expired',
  SUSPENDED: 'status.suspended',
  REVOKED: 'status.revoked',
  BANNED: 'status.banned',
};

export function LicensesView() {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const { selectLicense } = useAppStore();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | LicenseStatus>('ALL');
  const [policyFilter, setPolicyFilter] = useState<string>('ALL');
  const [page, setPage] = useState(0);
  const [issueOpen, setIssueOpen] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const bulkActions = useLicenseBulkActions((action, ids) => {
    console.log(`bulk ${action} on`, ids);
  });

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function selectAll() {
    setSelectedIds(new Set(pageItems.map((l) => l.id)));
  }
  function clearSelection() {
    setSelectedIds(new Set());
  }

  const filtered = useMemo(() => {
    return licenses.filter((l) => {
      if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
      if (policyFilter !== 'ALL' && l.policyId !== policyFilter) return false;
      if (query) {
        const customer = customers.find((c) => c.id === l.customerId);
        const product = products.find((p) => p.id === l.productId);
        const haystack = `${l.key} ${customer?.email ?? ''} ${customer?.name ?? ''} ${product?.name ?? ''}`.toLowerCase();
        if (!haystack.includes(query.toLowerCase())) return false;
      }
      return true;
    });
  }, [query, statusFilter, policyFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageItems = filtered.slice(currentPage * PAGE_SIZE, currentPage * PAGE_SIZE + PAGE_SIZE);

  function openDetail(licenseId: string) {
    selectLicense(licenseId);
    setDrawerId(licenseId);
  }

  function handleExport() {
    toast.success('Exported', { description: `${filtered.length} licenses → licenses-export.csv` });
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="surface-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-[var(--muted-foreground)]" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder={t('licenses.searchPlaceholder')}
            className="h-10 rounded-full bg-[var(--accent)]/60 border-transparent ps-10"
          />
        </div>

        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v as 'ALL' | LicenseStatus); setPage(0); }}>
          <SelectTrigger className="w-[140px] h-10 rounded-full">
            <Filter className="size-4 text-[var(--muted-foreground)]" />
            <SelectValue placeholder={t('licenses.filter.status')} />
          </SelectTrigger>
          <SelectContent className="rounded-2xl">
            <SelectItem value="ALL">{t('common.all')}</SelectItem>
            {(['ACTIVE', 'TRIAL', 'PENDING', 'SUSPENDED', 'EXPIRED', 'REVOKED', 'BANNED'] as LicenseStatus[]).map((s) => (
              <SelectItem key={s} value={s}>{t(STATUS_KEY[s])}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={policyFilter} onValueChange={(v) => { setPolicyFilter(v); setPage(0); }}>
          <SelectTrigger className="w-[180px] h-10 rounded-full">
            <SelectValue placeholder={t('licenses.filter.policy')} />
          </SelectTrigger>
          <SelectContent className="rounded-2xl">
            <SelectItem value="ALL">{t('common.all')}</SelectItem>
            {policies.map((p) => (
              <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex-1" />

        <Button variant="ghost" className="rounded-full gap-2" onClick={handleExport}>
          <Download className="size-4" />
          <span className="hidden sm:inline">{t('licenses.bulk.export')}</span>
        </Button>
        <Button variant="outline" className="rounded-full gap-2" onClick={() => setBulkImportOpen(true)}>
          <Upload className="size-4" />
          <span className="hidden sm:inline">Import CSV</span>
        </Button>
        <Button className="rounded-full gap-2" onClick={() => setIssueOpen(true)}>
          <Plus className="size-4" />
          {t('licenses.issue')}
        </Button>
      </div>

      {/* Table card */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto scroll-soft">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-start text-xs uppercase tracking-wider text-[var(--muted-foreground)] bg-[var(--muted)]/40">
                <th className="text-start font-medium px-4 py-3 w-10">
                  <Checkbox
                    checked={pageItems.length > 0 && pageItems.every((l) => selectedIds.has(l.id))}
                    onCheckedChange={(v) => (v ? selectAll() : clearSelection())}
                    aria-label="Select all on page"
                  />
                </th>
                <th className="text-start font-medium px-4 py-3">{t('licenses.col.key')}</th>
                <th className="text-start font-medium px-4 py-3">{t('licenses.col.customer')}</th>
                <th className="text-start font-medium px-4 py-3 hidden md:table-cell">{t('licenses.col.product')}</th>
                <th className="text-start font-medium px-4 py-3">{t('licenses.col.status')}</th>
                <th className="text-start font-medium px-4 py-3 hidden lg:table-cell">{t('licenses.col.issuedAt')}</th>
                <th className="text-start font-medium px-4 py-3 hidden lg:table-cell">{t('licenses.col.expiresAt')}</th>
                <th className="text-start font-medium px-4 py-3 hidden sm:table-cell">{t('licenses.col.machines')}</th>
                <th className="text-end font-medium px-4 py-3">{t('licenses.col.actions')}</th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence>
                {pageItems.map((license, i) => {
                  const customer = customers.find((c) => c.id === license.customerId);
                  const product = products.find((p) => p.id === license.productId);
                  return (
                    <motion.tr
                      key={license.id}
                      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.02 }}
                      onClick={() => openDetail(license.id)}
                      className={cn(
                        'border-t border-[var(--border)] cursor-pointer hover:bg-[var(--accent)]/40 transition-colors group',
                        selectedIds.has(license.id) && 'bg-[color-mix(in_oklch,var(--primary)_4%,transparent)]'
                      )}
                    >
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={selectedIds.has(license.id)}
                          onCheckedChange={() => toggleSelect(license.id)}
                          aria-label={`Select ${license.key}`}
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {/* Shared-element transition — layoutId matches the drawer header */}
                        <motion.span layoutId={`license-key-${license.id}`} transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 30 }}>
                          {license.key}
                        </motion.span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-base">{customer?.countryFlag}</span>
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate">{customer?.name ?? customer?.email}</div>
                            <div className="text-xs text-[var(--muted-foreground)] truncate">{customer?.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell">
                        <Badge variant="outline" className="rounded-full font-normal">{product?.name}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <LicenseStatusBadge status={license.status} />
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell text-[var(--muted-foreground)] tnum">
                        {formatDate(license.issuedAt, locale)}
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell text-[var(--muted-foreground)] tnum">
                        {license.expiresAt ? formatDate(license.expiresAt, locale) : t('common.duration.forever')}
                      </td>
                      <td className="px-4 py-3 hidden sm:table-cell tnum">
                        <span className="num-display">{license.machineCount}</span>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 rounded-full"
                            onClick={() => openDetail(license.id)}
                            aria-label={t('common.view')}
                          >
                            <Eye className="size-4" />
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="size-8 rounded-full">
                                <MoreHorizontal className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="rounded-2xl min-w-[180px]">
                              <DropdownMenuItem className="rounded-xl gap-2 cursor-pointer" onClick={() => openDetail(license.id)}>
                                <Eye className="size-4" /> {t('common.view')}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="rounded-xl gap-2 cursor-pointer"
                                onClick={() => toast.info('Extend license (demo)', { description: license.key })}
                              >
                                <Clock className="size-4" /> {t('licenses.detail.actions.extend')}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="rounded-xl gap-2 cursor-pointer text-[var(--warning)] focus:text-[var(--warning)]"
                                onClick={() => toast.warning('Suspend (demo)', { description: license.key })}
                              >
                                <Pause className="size-4" /> {t('licenses.detail.actions.suspend')}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="rounded-xl gap-2 cursor-pointer text-[var(--destructive)] focus:text-[var(--destructive)]"
                                onClick={() => toastWithUndo({
                                  message: 'License revoked',
                                  description: `${license.key} — effective on next heartbeat`,
                                  onUndo: () => toastSuccess('License restored', { description: license.key }),
                                })}
                              >
                                <Ban className="size-4" /> {t('licenses.detail.actions.revoke')}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border)]">
          <div className="text-xs text-[var(--muted-foreground)] tnum">
            {t('licenses.count', { count: filtered.length })}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="size-8 rounded-full disabled:opacity-30"
              disabled={currentPage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              aria-label={t('common.previous')}
            >
              <ChevronLeft className="size-4 flip-rtl" />
            </Button>
            <span className="text-sm tnum text-[var(--muted-foreground)]">
              {currentPage + 1} {t('common.of')} {pageCount}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 rounded-full disabled:opacity-30"
              disabled={currentPage >= pageCount - 1}
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
              aria-label={t('common.next')}
            >
              <ChevronRight className="size-4 flip-rtl" />
            </Button>
          </div>
        </div>
      </div>

      <LicenseDetailDrawer
        licenseId={drawerId}
        onClose={() => { setDrawerId(null); selectLicense(null); }}
      />
      <IssueLicenseDialog open={issueOpen} onOpenChange={setIssueOpen} />
      <BulkImportDialog open={bulkImportOpen} onOpenChange={setBulkImportOpen} />

      {/* Floating bulk action bar — appears when licenses are selected */}
      <BulkActionBar
        selectedIds={[...selectedIds]}
        totalInView={pageItems.length}
        onSelectAll={selectAll}
        onClearSelection={clearSelection}
        actions={bulkActions}
        itemName="license"
      />
    </div>
  );
}
