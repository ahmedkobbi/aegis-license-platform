'use client';

import { useState, useEffect, useCallback } from 'react';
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
  Loader2,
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
 * SECURITY: The TOTP secret and backup codes are generated SERVER-SIDE
 * via POST /api/v1/totp/enroll and GET /api/v1/totp/backup-codes.
 * The client NEVER generates crypto secrets.
 *
 * Per master spec §8.1 + §10:
 *   "TOTP secrets encrypted at rest (envelope encryption)."
 *   "backup codes hashed like passwords, single-use."
 */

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
  const [secret, setSecret] = useState('');
  const [otpauthUri, setOtpauthUri] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [showCodes, setShowCodes] = useState(false);
  const [loadingSecret, setLoadingSecret] = useState(false);
  const [loadingBackupCodes, setLoadingBackupCodes] = useState(false);

  // SECURITY: Fetch TOTP secret from the SERVER — never generate client-side.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingSecret(true);
    async function fetchSecret() {
      try {
        const res = await fetch('/api/v1/totp/enroll', { method: 'POST' });
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        const json = await res.json();
        if (cancelled) return;
        setSecret(json.data.secret);
        setOtpauthUri(json.data.uri);
      } catch (e) {
        if (!cancelled) {
          toast.error('Failed to generate TOTP secret', { description: (e as Error).message });
          onOpenChange(false);
        }
      } finally {
        if (!cancelled) setLoadingSecret(false);
      }
    }
    void fetchSecret();
    return () => { cancelled = true; };
  }, [open, onOpenChange]);

  // SECURITY: Fetch backup codes from the SERVER after TOTP verification.
  const fetchBackupCodes = useCallback(async () => {
    setLoadingBackupCodes(true);
    try {
      const res = await fetch('/api/v1/totp/backup-codes');
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const json = await res.json();
      setBackupCodes(json.data.codes);
    } catch (e) {
      toast.error('Failed to generate backup codes', { description: (e as Error).message });
    } finally {
      setLoadingBackupCodes(false);
    }
  }, []);

  function reset() {
    setStep('qr');
    setCode('');
    setCopied(null);
    setShowCodes(false);
    setSecret('');
    setOtpauthUri('');
    setBackupCodes([]);
  }

  function copy(text: string, label: string) {
    navigator.clipboard?.writeText(text);
    setCopied(label);
    toast.success(`${label} copied`);
    setTimeout(() => setCopied(null), 2000);
  }

  // Reset when dialog closes.
  useEffect(() => {
    if (!open) {
      const id = setTimeout(reset, 300);
      return () => clearTimeout(id);
    }
  }, [open]);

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
                  {loadingSecret ? (
                    <div className="size-[180px] grid place-items-center">
                      <Loader2 className="size-8 animate-spin text-[var(--muted-foreground)]" />
                    </div>
                  ) : (
                    <QRCodeSVG value={otpauthUri} size={180} level="M" />
                  )}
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

              <Button className="w-full rounded-full gap-2 h-11" onClick={() => setStep('verify')} disabled={loadingSecret || !secret}>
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
                  onClick={async () => {
                    // SECURITY: Verify the TOTP code server-side.
                    try {
                      const res = await fetch('/api/v1/totp/verify', {
                        method: 'POST',
                        headers: { 'content-type': 'application/json' },
                        body: JSON.stringify({ code, secret }),
                      });
                      if (!res.ok) throw new Error('Verification failed');
                      toast.success('TOTP verified — generating backup codes');
                      await fetchBackupCodes();
                      setStep('backup');
                    } catch (e) {
                      toast.error('Verification failed', { description: (e as Error).message });
                    }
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
                {loadingBackupCodes ? (
                  <div className="col-span-2 py-4 grid place-items-center">
                    <Loader2 className="size-6 animate-spin text-[var(--muted-foreground)]" />
                  </div>
                ) : (
                  backupCodes.map((c, i) => (
                    <div
                      key={i}
                      className="font-mono text-sm rounded-xl p-2 bg-[var(--muted)]/50 text-center tracking-wider"
                    >
                      {showCodes ? c : '••••-••••-••••'}
                    </div>
                  ))
                )}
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
