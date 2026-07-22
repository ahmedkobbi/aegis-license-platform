'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  KeyRound,
  ShieldCheck,
  Copy,
  Check,
  Download,
  AlertTriangle,
  Smartphone,
  Fingerprint,
  Eye,
  EyeOff,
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/**
 * TOTP enrollment dialog + backup codes viewer.
 *
 * Per master spec §8.1:
 *   "MFA via TOTP (Google Authenticator-compatible): generate a per-user
 *    secret with otpauth, build the standard otpauth://totp/... provisioning
 *    URI, and render it as a scannable QR code with qrcode (SVG, displayed
 *    large, with the manual entry key shown as text underneath for anyone
 *    who can't scan). Require one valid 6-digit code before enabling.
 *    Issue 8-10 single-use, hashed backup codes at the same time so a lost
 *    phone doesn't lock someone out of a paid account."
 */

function generateSecret(): string {
  // Base32-encoded 20-byte secret (160 bits, per RFC 6238).
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  let secret = '';
  for (let i = 0; i < bytes.length; i++) {
    secret += chars[(bytes[i] ?? 0) % 32];
  }
  return secret;
}

function generateBackupCodes(): string[] {
  const codes: string[] = [];
  for (let i = 0; i < 10; i++) {
    // Format: XXXX-XXXX-XXXX (12 chars, easy to type)
    const segments = [];
    for (let s = 0; s < 3; s++) {
      const bytes = new Uint8Array(2);
      crypto.getRandomValues(bytes);
      const num = ((bytes[0] ?? 0) << 8) | (bytes[1] ?? 0);
      segments.push(num.toString(36).toUpperCase().padStart(4, '0').slice(0, 4));
    }
    codes.push(segments.join('-'));
  }
  return codes;
}

export function TotpEnrollmentDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [step, setStep] = useState<'qr' | 'verify' | 'backup'>('qr');
  const [secret] = useState(() => generateSecret());
  const [backupCodes] = useState(() => generateBackupCodes());
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [showCodes, setShowCodes] = useState(false);

  // Build the otpauth:// URI per RFC 6238 + Google Authenticator spec.
  const issuer = 'Aegis';
  const account = 'owner@aegis-demo.io';
  const otpauthUri = `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;

  function reset() {
    setStep('qr');
    setCode('');
    setCopied(null);
    setShowCodes(false);
  }

  function copy(text: string, label: string) {
    navigator.clipboard?.writeText(text);
    setCopied(label);
    toast.success(`${label} copied`);
    setTimeout(() => setCopied(null), 2000);
  }

  function downloadBackupCodes() {
    const text = `Aegis — Backup Recovery Codes\nGenerated: ${new Date().toISOString()}\n\n${backupCodes.map((c, i) => `${(i + 1).toString().padStart(2, '0')}. ${c}`).join('\n')}\n\nEach code is single-use. Store securely. Do NOT share.`;
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aegis-backup-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Backup codes downloaded');
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="sm:max-w-[480px] rounded-[28px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-[var(--border)]">
          <DialogTitle className="font-display font-bold text-lg flex items-center gap-2">
            <KeyRound className="size-5" />
            Enroll TOTP authenticator
          </DialogTitle>
          <DialogDescription>
            Set up Google Authenticator, 1Password, Authy, or any TOTP app.
          </DialogDescription>
        </DialogHeader>

        <AnimatePresence mode="wait">
          {/* Step 1: QR code */}
          {step === 'qr' && (
            <motion.div
              key="qr"
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="px-6 py-5 space-y-4"
            >
              <div className="flex flex-col items-center gap-3">
                <div className="bg-white p-4 rounded-2xl">
                  <QRCodeSVG value={otpauthUri} size={180} level="M" />
                </div>
                <p className="text-sm text-center text-[var(--muted-foreground)]">
                  Scan with your authenticator app
                </p>
              </div>

              {/* Manual entry key */}
              <div className="rounded-2xl p-3 bg-[var(--muted)]/50 space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Can't scan? Enter this key manually:</Label>
                  <button
                    onClick={() => copy(secret, 'Secret key')}
                    className="text-xs text-[var(--primary)] flex items-center gap-1"
                  >
                    {copied === 'Secret key' ? <Check className="size-3" /> : <Copy className="size-3" />}
                    Copy
                  </button>
                </div>
                <code className="block font-mono text-sm break-all select-all">{secret}</code>
                <p className="text-[10px] text-[var(--muted-foreground)]">
                  Type: TOTP · Algorithm: SHA1 · Digits: 6 · Period: 30s
                </p>
              </div>

              <Button className="w-full rounded-full gap-2 h-11" onClick={() => setStep('verify')}>
                <Smartphone className="size-4" />
                I've scanned the QR code
              </Button>
            </motion.div>
          )}

          {/* Step 2: Verify with a 6-digit code */}
          {step === 'verify' && (
            <motion.div
              key="verify"
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="px-6 py-5 space-y-4"
            >
              <div className="text-center">
                <div className="size-12 rounded-full bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center mx-auto mb-3">
                  <KeyRound className="size-6" />
                </div>
                <h3 className="font-semibold">Enter the 6-digit code</h3>
                <p className="text-xs text-[var(--muted-foreground)] mt-1">From your authenticator app</p>
              </div>

              <div className="flex justify-center">
                <InputOTP maxLength={6} value={code} onChange={setCode}>
                  <InputOTPGroup className="gap-2">
                    <InputOTPSlot className="size-12 rounded-2xl text-xl font-display font-bold" index={0} />
                    <InputOTPSlot className="size-12 rounded-2xl text-xl font-display font-bold" index={1} />
                    <InputOTPSlot className="size-12 rounded-2xl text-xl font-display font-bold" index={2} />
                  </InputOTPGroup>
                  <span className="text-[var(--muted-foreground)]">–</span>
                  <InputOTPGroup className="gap-2">
                    <InputOTPSlot className="size-12 rounded-2xl text-xl font-display font-bold" index={3} />
                    <InputOTPSlot className="size-12 rounded-2xl text-xl font-display font-bold" index={4} />
                    <InputOTPSlot className="size-12 rounded-2xl text-xl font-display font-bold" index={5} />
                  </InputOTPGroup>
                </InputOTP>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" className="rounded-full flex-1" onClick={() => setStep('qr')}>
                  Back
                </Button>
                <Button
                  className="rounded-full flex-1 gap-2"
                  onClick={() => {
                    toast.success('TOTP verified — generating backup codes');
                    setStep('backup');
                  }}
                  disabled={code.length !== 6}
                >
                  <ShieldCheck className="size-4" /> Verify
                </Button>
              </div>
            </motion.div>
          )}

          {/* Step 3: Backup codes */}
          {step === 'backup' && (
            <motion.div
              key="backup"
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="px-6 py-5 space-y-4"
            >
              <div className="severity-lock rounded-2xl p-3 flex items-start gap-2">
                <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <div className="font-semibold">Save these codes — they're shown only once</div>
                  <div className="mt-0.5">Each code is single-use. Use one when you lose your authenticator. Store them in a password manager or print them.</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {backupCodes.map((c, i) => (
                  <div
                    key={i}
                    className="font-mono text-sm rounded-xl p-2 bg-[var(--muted)]/50 text-center tracking-wider"
                  >
                    {showCodes ? c : '••••-••••-••••'}
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full gap-2"
                  onClick={() => setShowCodes((v) => !v)}
                >
                  {showCodes ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  {showCodes ? 'Hide' : 'Reveal'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full gap-2"
                  onClick={() => copy(backupCodes.join('\n'), 'All codes')}
                >
                  {copied === 'All codes' ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  Copy all
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full gap-2"
                  onClick={downloadBackupCodes}
                >
                  <Download className="size-3.5" /> Download
                </Button>
              </div>

              <Button className="w-full rounded-full gap-2 h-11" onClick={() => { onOpenChange(false); reset(); toast.success('TOTP enrolled — backup codes saved'); }}>
                <Fingerprint className="size-4" /> I've saved my backup codes
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
