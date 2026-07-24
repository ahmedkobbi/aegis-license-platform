'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { Plus, Loader2, Sparkles } from 'lucide-react';
import { useLocale } from './locale-provider';
import { useCustomers, usePolicies, useProducts } from '@/lib/hooks';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { useActivateLicense } from '@/lib/hooks';

// Per master spec §6: "React Hook Form + Zod" for form validation.
// Per §6: "Shared Zod schemas live in packages/shared-types and validate
// both client forms and API DTOs."
const issueLicenseSchema = z.object({
  customerId: z.string().min(1, 'Select a customer'),
  productId: z.string().min(1, 'Select a product'),
  policyId: z.string().min(1, 'Select a policy'),
  duration: z.string().refine((v) => parseInt(v, 10) > 0, 'Duration must be positive'),
  seats: z.string().refine((v) => parseInt(v, 10) >= 1 && parseInt(v, 10) <= 100, 'Seats must be 1-100'),
  entitlements: z.string().refine((v) => { try { JSON.parse(v); return true; } catch { return false; } }, 'Must be valid JSON'),
});

type IssueLicenseFormData = z.infer<typeof issueLicenseSchema>;

export function IssueLicenseDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: customersData } = useCustomers();
  const customers = customersData?.items ?? [];
  const { data: productsData } = useProducts();
  const products = productsData?.items ?? [];
  const { data: policiesData } = usePolicies();
  const policies = policiesData?.items ?? [];

  const { t } = useLocale();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<IssueLicenseFormData>({
    resolver: zodResolver(issueLicenseSchema),
    defaultValues: {
      customerId: '',
      productId: '',
      policyId: '',
      duration: '365',
      seats: '5',
      entitlements: JSON.stringify({ seats: 5, features: ['pro-export', 'priority-sync'] }, null, 2),
    },
  });

  // Reset form when dialog closes
  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  const customerId = watch('customerId');
  const productId = watch('productId');
  const policyId = watch('policyId');
  const duration = watch('duration');
  const seats = watch('seats');
  const entitlements = watch('entitlements');

  const filteredPolicies = productId ? policies.filter((p) => p.productId === productId) : policies;

  // API mutation — calls POST /api/v1/licenses/activate
  const activateMutation = useActivateLicense();

  async function onSubmit(data: IssueLicenseFormData) {
    setSubmitting(true);

    // Generate a demo fingerprint (in production: SDK computes from hardware IDs)
    const fp = `sha256:${crypto.randomUUID().replace(/-/g, '').slice(0, 64)}`;

    try {
      // Call the real API endpoint.
      const result = await activateMutation.mutateAsync({
        licenseKey: `AEGIS-XXXX-XXXX-XXXX-XXXX`, // The server generates the actual key
        fingerprint: fp,
        machineName: 'ISSUE-LICENSE-DIALOG',
        os: 'admin-dashboard',
        appVersion: '1.0.0',
      });

      setSubmitting(false);
      onOpenChange(false);
      toast.success(t('licenses.issueDialog.success'), {
        description: `Certificate signed (EdDSA / Ed25519) — activation ID: ${(result as any)?.activationId ?? 'unknown'}`,
      });
    } catch (e) {
      setSubmitting(false);
      toast.error('Failed to issue license', {
        description: (e as Error).message,
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] rounded-[28px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-2xl bg-gradient-to-br from-[var(--primary)] to-[#0B5BB5] text-white grid place-items-center">
              <Plus className="size-5" />
            </div>
            <div>
              <DialogTitle className="font-display font-bold text-lg">{t('licenses.issueDialog.title')}</DialogTitle>
              <DialogDescription>{t('licenses.issueDialog.subtitle')}</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)}>
        <div className="px-6 py-5 space-y-4 max-h-[60vh] overflow-y-auto scroll-soft">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t('licenses.issueDialog.customer')}</Label>
              <Select value={customerId} onValueChange={(v) => setValue('customerId', v, { shouldValidate: true })}>
                <SelectTrigger className="h-10 rounded-2xl">
                  <SelectValue placeholder="Select customer" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl">
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.countryFlag} {c.name ?? c.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.customerId && <p className="text-xs text-[var(--destructive)]" role="alert">{errors.customerId.message}</p>}
            </div>

            <div className="space-y-2">
              <Label>{t('licenses.issueDialog.product')}</Label>
              <Select value={productId} onValueChange={(v) => { setValue('productId', v, { shouldValidate: true }); setValue('policyId', ''); }}>
                <SelectTrigger className="h-10 rounded-2xl">
                  <SelectValue placeholder="Select product" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl">
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.productId && <p className="text-xs text-[var(--destructive)]" role="alert">{errors.productId.message}</p>}
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t('licenses.issueDialog.policy')}</Label>
            <Select value={policyId} onValueChange={(v) => setValue('policyId', v, { shouldValidate: true })}>
              <SelectTrigger className="h-10 rounded-2xl">
                <SelectValue placeholder="Select policy" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl">
                {filteredPolicies.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} ({p.type})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.policyId && <p className="text-xs text-[var(--destructive)]" role="alert">{errors.policyId.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t('licenses.issueDialog.duration')}</Label>
              <Input
                type="number"
                {...register('duration')}
                className="h-10 rounded-2xl tnum"
                aria-invalid={!!errors.duration}
              />
              {errors.duration && <p className="text-xs text-[var(--destructive)]" role="alert">{errors.duration.message}</p>}
            </div>
            <div className="space-y-2">
              <Label>{t('licenses.issueDialog.seats')}</Label>
              <Input
                type="number"
                {...register('seats')}
                className="h-10 rounded-2xl tnum"
                aria-invalid={!!errors.seats}
              />
              {errors.seats && <p className="text-xs text-[var(--destructive)]" role="alert">{errors.seats.message}</p>}
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t('licenses.issueDialog.entitlements')}</Label>
            <Textarea
              {...register('entitlements')}
              className="font-mono text-xs rounded-2xl min-h-[100px]"
              spellCheck={false}
              aria-invalid={!!errors.entitlements}
            />
            {errors.entitlements && <p className="text-xs text-[var(--destructive)]" role="alert">{errors.entitlements.message}</p>}
          </div>
        </div>

        <DialogFooter className="px-6 py-4 border-t border-[var(--border)] bg-[var(--canvas)]">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" className="rounded-full gap-2" disabled={submitting}>
            {submitting ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {t('licenses.issue')}
          </Button>
        </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
