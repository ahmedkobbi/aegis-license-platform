'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Loader2, Sparkles } from 'lucide-react';
import { useLocale } from './locale-provider';
import { customers, products, policies } from '@/lib/mock-data';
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

export function IssueLicenseDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useLocale();
  const [customerId, setCustomerId] = useState('');
  const [productId, setProductId] = useState('');
  const [policyId, setPolicyId] = useState('');
  const [duration, setDuration] = useState('365');
  const [seats, setSeats] = useState('5');
  const [entitlements, setEntitlements] = useState(
    JSON.stringify({ seats: 5, features: ['pro-export', 'priority-sync'] }, null, 2)
  );
  const [submitting, setSubmitting] = useState(false);

  const filteredPolicies = productId ? policies.filter((p) => p.productId === productId) : policies;

  function handleSubmit() {
    if (!customerId || !productId || !policyId) {
      toast.error('Select a customer, product, and policy');
      return;
    }
    try {
      JSON.parse(entitlements);
    } catch {
      toast.error('Entitlements must be valid JSON');
      return;
    }
    setSubmitting(true);
    // Demo — real impl POSTs to /v1/licenses/issue with Idempotency-Key.
    setTimeout(() => {
      setSubmitting(false);
      onOpenChange(false);
      toast.success(t('licenses.issueDialog.success'), {
        description: 'Certificate signed (EdDSA / Ed25519) and delivered',
      });
    }, 1300);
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

        <div className="px-6 py-5 space-y-4 max-h-[60vh] overflow-y-auto scroll-soft">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t('licenses.issueDialog.customer')}</Label>
              <Select value={customerId} onValueChange={setCustomerId}>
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
            </div>

            <div className="space-y-2">
              <Label>{t('licenses.issueDialog.product')}</Label>
              <Select value={productId} onValueChange={(v) => { setProductId(v); setPolicyId(''); }}>
                <SelectTrigger className="h-10 rounded-2xl">
                  <SelectValue placeholder="Select product" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl">
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t('licenses.issueDialog.policy')}</Label>
            <Select value={policyId} onValueChange={setPolicyId}>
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
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t('licenses.issueDialog.duration')}</Label>
              <Input
                type="number"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="h-10 rounded-2xl tnum"
              />
            </div>
            <div className="space-y-2">
              <Label>{t('licenses.issueDialog.seats')}</Label>
              <Input
                type="number"
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
                className="h-10 rounded-2xl tnum"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t('licenses.issueDialog.entitlements')}</Label>
            <Textarea
              value={entitlements}
              onChange={(e) => setEntitlements(e.target.value)}
              className="font-mono text-xs rounded-2xl min-h-[100px]"
              spellCheck={false}
            />
          </div>
        </div>

        <DialogFooter className="px-6 py-4 border-t border-[var(--border)] bg-[var(--canvas)]">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button className="rounded-full gap-2" onClick={handleSubmit} disabled={submitting}>
            {submitting ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {t('licenses.issue')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
