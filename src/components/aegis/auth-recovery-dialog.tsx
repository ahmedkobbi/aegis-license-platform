'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mail,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { AegisMark } from './aegis-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/**
 * Auth recovery screens — email verification + password reset.
 *
 * Per master spec §8.1:
 *   "Email/password signup + login (Argon2id), email verification, password
 *    reset with single-use expiring tokens — kept as the universal fallback."
 *   "Account recovery for a lost/all-passkeys scenario: fall back to email
 *    verification + re-enrollment, never a silent bypass."
 *
 * Two modes:
 *   - VERIFY_EMAIL: shown after signup. Displays "we sent a code to your email"
 *     with a 6-digit input. Resend timer.
 *   - RESET_PASSWORD: shown when user clicks "Forgot password?". Two steps:
 *     (1) enter email → we send a reset link, (2) enter new password.
 *
 * These are rendered as a modal overlay on the login screen, not separate
 * routes — simpler for the demo. In production they'd be /verify-email and
 * /reset-password routes with the token in the URL.
 */

type Mode = 'verify-email' | 'reset-password' | 'reset-success';

export function AuthRecoveryDialog({
  open,
  onOpenChange,
  initialMode = 'verify-email',
  email,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: Mode;
  email?: string;
}) {
  const { t } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [emailInput, setEmailInput] = useState(email ?? '');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Reset state when dialog opens
  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setEmailInput(email ?? '');
      setCode('');
      setNewPassword('');
      setConfirmPassword('');
      setResendTimer(60);
    }
  }, [open, initialMode, email]);

  // Resend countdown timer
  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = setInterval(() => setResendTimer((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearInterval(id);
  }, [resendTimer]);

  function handleVerify() {
    if (code.length !== 6) {
      toast.error('Enter the full 6-digit code');
      return;
    }
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      onOpenChange(false);
      toast.success('Email verified', { description: 'Your account is now active' });
    }, 1000);
  }

  function handleSendResetLink() {
    if (!emailInput || !/.+@.+\..+/.test(emailInput)) {
      toast.error('Enter a valid email address');
      return;
    }
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      toast.success('Reset link sent', { description: `Check ${emailInput} for a password reset link` });
      onOpenChange(false);
    }, 1000);
  }

  function handleResetPassword() {
    if (newPassword.length < 12) {
      toast.error('Password must be at least 12 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      setMode('reset-success');
    }, 1000);
  }

  const passwordStrength = computePasswordStrength(newPassword);

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 backdrop-blur-sm p-4"
      onClick={(e) => e.target === e.currentTarget && onOpenChange(false)}
    >
      <motion.div
        initial={reducedMotion ? false : { scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={reducedMotion ? { opacity: 0 } : { scale: 0.95, opacity: 0 }}
        transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 30 }}
        className="surface-pop w-full max-w-md p-8"
      >
        <div className="flex items-center gap-3 mb-6">
          <AegisMark size={36} />
          <div>
            <div className="font-display font-extrabold text-xl">Aegis</div>
            <div className="text-xs text-[var(--muted-foreground)]">
              {mode === 'verify-email' ? 'Email verification' : mode === 'reset-password' ? 'Password reset' : 'Password updated'}
            </div>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {/* ── VERIFY EMAIL ── */}
          {mode === 'verify-email' && (
            <motion.div
              key="verify"
              initial={reducedMotion ? false : { opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 20 }}
              className="space-y-4"
            >
              <div className="text-center">
                <div className="size-14 rounded-full bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center mx-auto mb-3">
                  <Mail className="size-7" />
                </div>
                <h2 className="font-display font-bold text-lg">Check your email</h2>
                <p className="text-sm text-[var(--muted-foreground)] mt-1">
                  We sent a 6-digit verification code to
                  <br />
                  <code className="font-mono text-sm">{emailInput || 'your email'}</code>
                </p>
              </div>

              <div className="flex justify-center">
                <InputOTP_
                  value={code}
                  onChange={setCode}
                />
              </div>

              <Button
                className="w-full h-11 rounded-full gap-2"
                onClick={handleVerify}
                disabled={submitting || code.length !== 6}
              >
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
                Verify email
              </Button>

              <div className="text-center text-sm">
                {resendTimer > 0 ? (
                  <span className="text-[var(--muted-foreground)]">
                    Resend code in {resendTimer}s
                  </span>
                ) : (
                  <button
                    onClick={() => { setResendTimer(60); toast.success('Code resent'); }}
                    className="text-[var(--primary)] hover:underline"
                  >
                    Resend code
                  </button>
                )}
              </div>
            </motion.div>
          )}

          {/* ── RESET PASSWORD ── */}
          {mode === 'reset-password' && (
            <motion.div
              key="reset"
              initial={reducedMotion ? false : { opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 20 }}
              className="space-y-4"
            >
              <div className="text-center">
                <div className="size-14 rounded-full bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center mx-auto mb-3">
                  <KeyRound className="size-7" />
                </div>
                <h2 className="font-display font-bold text-lg">Reset your password</h2>
                <p className="text-sm text-[var(--muted-foreground)] mt-1">
                  Enter your email and we'll send you a reset link
                </p>
              </div>

              <div className="space-y-2">
                <Label>Email address</Label>
                <Input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="h-11 rounded-2xl"
                  placeholder="you@company.com"
                />
              </div>

              <Button
                className="w-full h-11 rounded-full gap-2"
                onClick={handleSendResetLink}
                disabled={submitting}
              >
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}
                Send reset link
              </Button>

              <button
                onClick={() => onOpenChange(false)}
                className="w-full text-center text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)] flex items-center justify-center gap-1"
              >
                <ArrowLeft className="size-3.5 flip-rtl" /> Back to login
              </button>
            </motion.div>
          )}

          {/* ── RESET SUCCESS ── */}
          {mode === 'reset-success' && (
            <motion.div
              key="success"
              initial={reducedMotion ? false : { opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-4 text-center"
            >
              <div className="size-14 rounded-full bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)] grid place-items-center mx-auto">
                <CheckCircle2 className="size-8" />
              </div>
              <div>
                <h2 className="font-display font-bold text-lg">Password updated</h2>
                <p className="text-sm text-[var(--muted-foreground)] mt-1">
                  Your password has been changed. For security, we've revoked all other sessions.
                </p>
              </div>
              <Button
                className="w-full h-11 rounded-full gap-2"
                onClick={() => onOpenChange(false)}
              >
                Sign in with new password
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

// Inline 6-digit OTP (avoids importing input-otp here for simplicity)
function InputOTP_({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-2">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <input
          key={i}
          type="text"
          inputMode="numeric"
          maxLength={1}
          value={value[i] ?? ''}
          onChange={(e) => {
            const digit = e.target.value.replace(/[^0-9]/g, '').slice(-1);
            const next = value.split('');
            next[i] = digit;
            onChange(next.join(''));
            // Auto-focus next input
            if (digit && i < 5) {
              const nextInput = e.target.parentElement?.children[i + 1] as HTMLInputElement;
              nextInput?.focus();
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !value[i] && i > 0) {
              const prevInput = e.currentTarget.parentElement?.children[i - 1] as HTMLInputElement;
              prevInput?.focus();
            }
          }}
          className="size-12 rounded-2xl text-center text-xl font-display font-bold border border-[var(--border)] bg-[var(--surface)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_oklch,var(--primary)_30%,transparent)] tnum"
        />
      ))}
    </div>
  );
}

function computePasswordStrength(password: string): { score: number; label: string; color: string } {
  if (!password) return { score: 0, label: '', color: 'var(--muted-foreground)' };
  let score = 0;
  if (password.length >= 12) score++;
  if (password.length >= 16) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 1) return { score, label: 'Weak', color: 'var(--destructive)' };
  if (score <= 2) return { score, label: 'Fair', color: 'var(--warning)' };
  if (score <= 3) return { score, label: 'Good', color: 'var(--info)' };
  if (score <= 4) return { score, label: 'Strong', color: 'var(--success)' };
  return { score, label: 'Excellent', color: 'var(--success)' };
}
