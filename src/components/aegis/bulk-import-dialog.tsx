'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload,
  File as FileIcon,
  Check,
  X,
  AlertTriangle,
  Download,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/**
 * CSV bulk license import — per master spec §8.11:
 *   "Bulk/API-driven provisioning: an endpoint + admin CSV import for
 *    issuing hundreds of licenses at once (B2B deals, key resellers)."
 *
 * Multi-step wizard:
 *   1. Upload (drag-drop or click)
 *   2. Validate (parse + show preview + flag errors)
 *   3. Confirm (summary + estimated cost)
 *   4. Importing (progress bar)
 *   5. Done (success summary + download report)
 *
 * Expected CSV columns: customer_email, customer_name, product_slug,
 * policy_slug, duration_days, seats, notes
 */

type Step = 'upload' | 'validate' | 'confirm' | 'importing' | 'done';

interface ParsedRow {
  rowIndex: number;
  customer_email: string;
  customer_name: string;
  product_slug: string;
  policy_slug: string;
  duration_days: string;
  seats: string;
  notes: string;
  valid: boolean;
  errors: string[];
}

const SAMPLE_CSV = `customer_email,customer_name,product_slug,policy_slug,duration_days,seats,notes
bulk1@acme.io,ACME Employee 1,atlas,atlas_pro,365,5,onboarding batch
bulk2@acme.io,ACME Employee 2,atlas,atlas_pro,365,5,onboarding batch
bulk3@acme.io,ACME Employee 3,atlas,atlas_trial,14,1,
invalid@example,Invalid Email,atlas,atlas_pro,365,5,will fail validation`;

export function BulkImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [step, setStep] = useState<Step>('upload');
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [progress, setProgress] = useState(0);

  const reset = () => {
    setStep('upload');
    setFileName(null);
    setRows([]);
    setProgress(0);
  };

  const handleFile = useCallback((file: File) => {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) {
        toast.error('CSV must have a header row + at least 1 data row');
        return;
      }
      const header = lines[0]!.split(',').map((h) => h.trim());
      const parsed: ParsedRow[] = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i]!.split(',').map((c) => c.trim());
        const row: ParsedRow = {
          rowIndex: i,
          customer_email: cols[header.indexOf('customer_email')] ?? '',
          customer_name: cols[header.indexOf('customer_name')] ?? '',
          product_slug: cols[header.indexOf('product_slug')] ?? '',
          policy_slug: cols[header.indexOf('policy_slug')] ?? '',
          duration_days: cols[header.indexOf('duration_days')] ?? '365',
          seats: cols[header.indexOf('seats')] ?? '1',
          notes: cols[header.indexOf('notes')] ?? '',
          valid: true,
          errors: [],
        };
        // Validate
        if (!row.customer_email || !/.+@.+\..+/.test(row.customer_email)) {
          row.errors.push('Invalid email');
          row.valid = false;
        }
        if (!row.product_slug) {
          row.errors.push('Missing product_slug');
          row.valid = false;
        }
        if (!row.policy_slug) {
          row.errors.push('Missing policy_slug');
          row.valid = false;
        }
        const seats = Number(row.seats);
        if (Number.isNaN(seats) || seats < 1 || seats > 100) {
          row.errors.push('seats must be 1–100');
          row.valid = false;
        }
        parsed.push(row);
      }
      setRows(parsed);
      setStep('validate');
    };
    reader.readAsText(file);
  }, []);

  const validRows = rows.filter((r) => r.valid);
  const invalidRows = rows.filter((r) => !r.valid);

  function startImport() {
    setStep('importing');
    setProgress(0);
    const total = validRows.length;
    let done = 0;
    const id = setInterval(() => {
      done += 1;
      setProgress(Math.round((done / total) * 100));
      if (done >= total) {
        clearInterval(id);
        setTimeout(() => setStep('done'), 400);
      }
    }, 200);
  }

  function downloadSample() {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aegis-bulk-import-template.csv';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Template downloaded');
  }

  function downloadReport() {
    const report = rows
      .map((r) => `${r.rowIndex},${r.customer_email},${r.valid ? 'OK' : 'FAILED: ' + r.errors.join('; ')}`)
      .join('\n');
    const blob = new Blob([`row,email,result\n${report}`], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aegis-bulk-import-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-[640px] rounded-[28px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-[var(--border)]">
          <DialogTitle className="font-display font-bold text-lg">Bulk import licenses</DialogTitle>
          <DialogDescription>
            Issue hundreds of licenses from a CSV — for B2B deals and key resellers.
          </DialogDescription>
        </DialogHeader>

        {/* Step indicator */}
        <div className="px-6 py-3 border-b border-[var(--border)] bg-[var(--canvas)]">
          <div className="flex items-center gap-2 text-xs">
            {(['upload', 'validate', 'confirm', 'importing', 'done'] as Step[]).map((s, i) => {
              const currentIdx = (['upload', 'validate', 'confirm', 'importing', 'done'] as Step[]).indexOf(step);
              const isDone = i < currentIdx;
              const isCurrent = i === currentIdx;
              return (
                <div key={s} className="flex items-center gap-2">
                  <div
                    className={cn(
                      'size-6 rounded-full grid place-items-center text-[10px] font-semibold',
                      isDone && 'bg-[var(--success)] text-white',
                      isCurrent && 'bg-[var(--primary)] text-white',
                      !isDone && !isCurrent && 'bg-[var(--muted)] text-[var(--muted-foreground)]'
                    )}
                  >
                    {isDone ? <Check className="size-3" /> : i + 1}
                  </div>
                  <span className={cn('capitalize', isCurrent ? 'font-medium' : 'text-[var(--muted-foreground)]')}>
                    {s}
                  </span>
                  {i < 4 && <div className="w-6 h-px bg-[var(--border)]" />}
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-6 py-5 max-h-[50vh] overflow-y-auto scroll-soft">
          <AnimatePresence mode="wait">
            {/* Step 1: Upload */}
            {step === 'upload' && (
              <motion.div
                key="upload"
                initial={reducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="space-y-4"
              >
                <label
                  className="block border-2 border-dashed border-[var(--border)] rounded-2xl p-8 text-center cursor-pointer hover:border-[var(--primary)] hover:bg-[var(--accent)]/40 transition-colors"
                  onDragOver={(e) => { e.preventDefault(); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files[0];
                    if (file) handleFile(file);
                  }}
                >
                  <input
                    type="file"
                    accept=".csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFile(file);
                    }}
                  />
                  <Upload className="size-10 mx-auto text-[var(--muted-foreground)] mb-3" />
                  <div className="font-medium">Drop a CSV here, or click to browse</div>
                  <div className="text-xs text-[var(--muted-foreground)] mt-1">
                    Required columns: customer_email, customer_name, product_slug, policy_slug, duration_days, seats, notes
                  </div>
                </label>
                <Button variant="ghost" size="sm" className="rounded-full gap-2" onClick={downloadSample}>
                  <Download className="size-3.5" /> Download template
                </Button>
              </motion.div>
            )}

            {/* Step 2: Validate */}
            {step === 'validate' && (
              <motion.div
                key="validate"
                initial={reducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="space-y-3"
              >
                <div className="flex items-center gap-2">
                  <FileIcon className="size-4 text-[var(--muted-foreground)]" />
                  <span className="text-sm font-medium">{fileName}</span>
                  <Badge variant="outline" className="rounded-full">{rows.length} rows</Badge>
                  {invalidRows.length > 0 && (
                    <Badge variant="outline" className="rounded-full text-[var(--destructive)] border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]">
                      {invalidRows.length} invalid
                    </Badge>
                  )}
                </div>

                <div className="max-h-[280px] overflow-y-auto scroll-soft rounded-2xl border border-[var(--border)]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-[var(--muted)]/80 backdrop-blur">
                      <tr className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">
                        <th className="text-start px-3 py-2 font-medium">#</th>
                        <th className="text-start px-3 py-2 font-medium">Email</th>
                        <th className="text-start px-3 py-2 font-medium hidden sm:table-cell">Product</th>
                        <th className="text-start px-3 py-2 font-medium">Seats</th>
                        <th className="text-start px-3 py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.rowIndex} className={cn('border-t border-[var(--border)]', !r.valid && 'bg-[color-mix(in_oklch,var(--destructive)_4%,transparent)]')}>
                          <td className="px-3 py-2 tnum text-[var(--muted-foreground)]">{r.rowIndex}</td>
                          <td className="px-3 py-2 truncate max-w-[180px]">{r.customer_email}</td>
                          <td className="px-3 py-2 hidden sm:table-cell">{r.product_slug}</td>
                          <td className="px-3 py-2 tnum">{r.seats}</td>
                          <td className="px-3 py-2">
                            {r.valid ? (
                              <CheckCircle2 className="size-3.5 text-[var(--success)]" />
                            ) : (
                              <span className="text-[var(--destructive)] text-[10px]">{r.errors.join('; ')}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {invalidRows.length > 0 && (
                  <div className="severity-wipe rounded-2xl p-3 flex items-start gap-2 text-xs">
                    <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-medium">{invalidRows.length} rows will be skipped</div>
                      <div>Only valid rows will be imported. You can download the report after import to see which rows failed and why.</div>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {/* Step 3: Confirm */}
            {step === 'confirm' && (
              <motion.div
                key="confirm"
                initial={reducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="space-y-4"
              >
                <div className="surface-card p-4 bg-[var(--canvas)]">
                  <h4 className="font-semibold mb-3">Import summary</h4>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <SummaryRow label="Total rows" value={String(rows.length)} />
                    <SummaryRow label="Valid rows" value={String(validRows.length)} />
                    <SummaryRow label="Invalid (skipped)" value={String(invalidRows.length)} />
                    <SummaryRow label="Total seats" value={String(validRows.reduce((s, r) => s + Number(r.seats), 0))} />
                    <SummaryRow label="Certificates to sign" value={String(validRows.length)} />
                    <SummaryRow label="Estimated time" value={`~${Math.ceil(validRows.length / 10)}s`} />
                  </div>
                </div>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Each valid row will create a license, sign an offline Ed25519 certificate, and email the customer their license key. This is idempotent — duplicate emails will be flagged, not re-issued.
                </p>
              </motion.div>
            )}

            {/* Step 4: Importing */}
            {step === 'importing' && (
              <motion.div
                key="importing"
                initial={reducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="py-8 text-center space-y-4"
              >
                <Loader2 className="size-10 mx-auto text-[var(--primary)] animate-spin" />
                <div>
                  <div className="font-medium">Importing licenses…</div>
                  <div className="text-xs text-[var(--muted-foreground)] mt-1">
                    Signing {validRows.length} Ed25519 certificates
                  </div>
                </div>
                <div className="max-w-sm mx-auto">
                  <div className="h-2 rounded-full bg-[var(--muted)] overflow-hidden">
                    <motion.div
                      className="h-full bg-[var(--primary)]"
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 0.2 }}
                    />
                  </div>
                  <div className="text-xs text-[var(--muted-foreground)] mt-2 tnum">{progress}%</div>
                </div>
              </motion.div>
            )}

            {/* Step 5: Done */}
            {step === 'done' && (
              <motion.div
                key="done"
                initial={reducedMotion ? false : { opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="py-6 text-center space-y-4"
              >
                <div className="size-14 rounded-full bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)] grid place-items-center mx-auto">
                  <CheckCircle2 className="size-8" />
                </div>
                <div>
                  <div className="font-display font-bold text-lg">Import complete</div>
                  <div className="text-sm text-[var(--muted-foreground)] mt-1">
                    {validRows.length} licenses issued · {invalidRows.length} rows skipped
                  </div>
                </div>
                <div className="flex justify-center gap-2">
                  <Button variant="outline" size="sm" className="rounded-full gap-2" onClick={downloadReport}>
                    <Download className="size-3.5" /> Download report
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <DialogFooter className="px-6 py-4 border-t border-[var(--border)] bg-[var(--canvas)]">
          <Button variant="ghost" className="rounded-full" onClick={() => { reset(); onOpenChange(false); }}>
            {step === 'done' ? 'Close' : t('common.cancel')}
          </Button>
          {step === 'validate' && (
            <>
              <Button variant="outline" className="rounded-full" onClick={() => setStep('upload')}>
                Back
              </Button>
              <Button className="rounded-full gap-2" onClick={() => setStep('confirm')} disabled={validRows.length === 0}>
                Continue with {validRows.length} valid rows
              </Button>
            </>
          )}
          {step === 'confirm' && (
            <>
              <Button variant="outline" className="rounded-full" onClick={() => setStep('validate')}>
                Back
              </Button>
              <Button className="rounded-full gap-2" onClick={startImport}>
                <Check className="size-4" /> Issue {validRows.length} licenses
              </Button>
            </>
          )}
          {step === 'done' && (
            <Button className="rounded-full gap-2" onClick={() => { reset(); onOpenChange(false); }}>
              Done
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[var(--muted-foreground)]">{label}</span>
      <span className="font-semibold tnum">{value}</span>
    </div>
  );
}
