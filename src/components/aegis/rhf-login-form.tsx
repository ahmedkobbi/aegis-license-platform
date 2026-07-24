'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, Fingerprint, ChevronRight } from 'lucide-react';
import { useAppStore } from '@/stores/app-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';

/**
 * React Hook Form + Zod login form — per master spec §6:
 *   "React Hook Form + Zod" for form validation.
 *   "Shared Zod schemas live in packages/shared-types and validate both
 *    client forms and API DTOs."
 *
 * This demonstrates the RHF + Zod pattern that should be used across
 * ALL forms in the admin + portal (issue license, settings, etc.).
 */

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(12, 'Password must be at least 12 characters').max(128),
  remember: z.boolean().default(true),
});

type LoginFormData = z.infer<typeof loginSchema>;

export function RhfLoginForm({ onSuccess }: { onSuccess?: () => void }) {
  const signIn = useAppStore((s) => s.signIn);
  const [loading, setLoading] = useState(false);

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
      password: 'demo-password',
      remember: true,
    },
  });

  const remember = watch('remember');

  async function onSubmit(data: LoginFormData) {
    setLoading(true);
    // In production: call the BFF proxy (POST /api/bff/auth/login)
    // which sets httpOnly cookies. Here: mock sign-in.
    setTimeout(() => {
      setLoading(false);
      toast.success('Password verified — AAL2 required', {
        description: 'Enter a 6-digit code from your authenticator',
      });
      onSuccess?.();
    }, 900);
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
    </div>
  );
}

import { cn } from '@/lib/utils';
