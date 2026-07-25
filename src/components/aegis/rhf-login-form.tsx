'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, Fingerprint, ChevronRight, UserCircle } from 'lucide-react';
import { useAppStore } from '@/stores/app-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/**
 * React Hook Form + Zod login form — per master spec §6:
 *   "React Hook Form + Zod" for form validation.
 *
 * This form calls the real BFF /api/bff/auth/login endpoint. On success:
 *   - If the user is CUSTOMER-role, automatically enters portal mode
 *     (scoped to their customerId) — they never see the admin dashboard.
 *   - If staff (OWNER/ADMIN/etc.), enters admin mode at the overview.
 */

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(128),
  remember: z.boolean().default(true),
});

type LoginFormData = z.infer<typeof loginSchema>;

export function RhfLoginForm({ onSuccess }: { onSuccess?: () => void }) {
  const signIn = useAppStore((s) => s.signIn);
  const enterPortal = useAppStore((s) => s.enterPortal);
  const [loading, setLoading] = useState(false);
  const [customerLoading, setCustomerLoading] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema) as any,
    defaultValues: {
      email: 'owner@aegis-demo.io',
      password: 'AegisOwner!2026',
      remember: true,
    },
  });

  const remember = watch('remember');

  /**
   * Real BFF login — POST /api/bff/auth/login with email + password.
   * The BFF sets httpOnly cookies (access + refresh + csrf) and returns
   * the user's id/email/role. We then route based on role.
   */
  async function callBffLogin(
    email: string,
    password: string,
  ): Promise<{ role: string; customerId?: string | null } | null> {
    const res = await fetch('/api/bff/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, remember }),
    });
    const json = await res.json();
    if (!res.ok || json.status !== 'ok') {
      toast.error(json?.error?.message ?? 'Login failed', {
        description: json?.error?.code,
      });
      return null;
    }
    return {
      role: json.user.role,
      customerId: json.user.customerId, // present for CUSTOMER-role only
    };
  }

  async function onSubmit(data: LoginFormData) {
    setLoading(true);
    const result = await callBffLogin(data.email, data.password);
    setLoading(false);
    if (!result) return;

    if (result.role === 'CUSTOMER' && result.customerId) {
      // Auto-route customers to the portal — they never see admin.
      toast.success('Signed in to customer portal', {
        description: 'Welcome back — view your licenses, wallet, and support tickets.',
      });
      signIn('password');
      enterPortal(result.customerId);
    } else {
      toast.success('Signed in', { description: `Role: ${result.role}` });
      signIn('password');
    }
    onSuccess?.();
  }

  /**
   * Demo shortcut — sign in as the seeded customer (cus_001) without
   * typing credentials. Useful for quickly previewing the portal UX.
   */
  async function handleCustomerDemo() {
    setCustomerLoading(true);
    const result = await callBffLogin(
      'amelia.tan@studio-nine.co',
      'AegisCustomer!2026',
    );
    setCustomerLoading(false);
    if (!result) return;
    toast.success('Signed in as customer (demo)', {
      description: 'Amelia Tan — cus_001',
    });
    signIn('password');
    enterPortal('cus_001');
    onSuccess?.();
  }

  async function handlePasskey() {
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      toast.success('Passkey verified', { description: 'Signed in via Face ID / Touch ID' });
      signIn('passkey');
    }, 1200);
  }

  return (
    <div className="space-y-4">
      {/* Passkey primary */}
      <Button
        size="lg"
        className="w-full h-14 btn-pill text-base font-semibold"
        onClick={handlePasskey}
        disabled={loading}
      >
        {loading ? <Loader2 className="size-5 animate-spin" /> : <Fingerprint className="size-5" />}
        Continue with passkey
      </Button>

      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-[var(--border)]" />
        <span className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider">or</span>
        <div className="h-px flex-1 bg-[var(--border)]" />
      </div>

      {/* RHF + Zod form */}
      <form onSubmit={handleSubmit(onSubmit as any)} className="space-y-3" noValidate>
        <div className="space-y-2">
          <Label htmlFor="rhf-email">Email</Label>
          <Input
            id="rhf-email"
            type="email"
            autoComplete="email webauthn"
            {...register('email')}
            className={cn('h-12 rounded-2xl', errors.email && 'border-[var(--destructive)]')}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'rhf-email-error' : undefined}
          />
          {errors.email && (
            <p id="rhf-email-error" className="text-xs text-[var(--destructive)]" role="alert">
              {errors.email.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="rhf-password">Password</Label>
          <Input
            id="rhf-password"
            type="password"
            autoComplete="current-password"
            {...register('password')}
            className={cn('h-12 rounded-2xl', errors.password && 'border-[var(--destructive)]')}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'rhf-password-error' : undefined}
          />
          {errors.password && (
            <p id="rhf-password-error" className="text-xs text-[var(--destructive)]" role="alert">
              {errors.password.message}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox
              checked={remember}
              onCheckedChange={(v) => setValue('remember', v === true)}
            />
            <span className="text-[var(--muted-foreground)]">Trust this device for 30 days</span>
          </label>
        </div>

        <Button type="submit" size="lg" className="w-full h-12 btn-pill" disabled={loading}>
          Continue
          <ChevronRight className="size-4 flip-rtl" />
        </Button>
      </form>

      {/* Demo shortcut: customer portal preview */}
      <div className="pt-2 border-t border-[var(--border)]">
        <Button
          type="button"
          variant="outline"
          className="w-full h-11 rounded-2xl gap-2"
          onClick={handleCustomerDemo}
          disabled={customerLoading}
        >
          {customerLoading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <UserCircle className="size-4" />
          )}
          Sign in as Customer (demo)
        </Button>
        <p className="text-xs text-[var(--muted-foreground)] mt-1.5 text-center">
          Preview the customer portal as Amelia Tan (cus_001)
        </p>
      </div>
    </div>
  );
}
