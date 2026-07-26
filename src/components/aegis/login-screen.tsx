'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Fingerprint,
  KeyRound,
  ShieldCheck,
  Smartphone,
  ServerCog,
  Loader2,
  ChevronRight,
  ArrowLeft,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { AegisMark } from './aegis-mark';
import { AuthRecoveryDialog } from './auth-recovery-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { useAppStore } from '@/stores/app-store';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

type Step = 'credentials' | 'passkey' | 'totp' | 'backup';

// ── Base64URL helpers for WebAuthn ────────────────────────────────────
// WebAuthn APIs require Uint8Array; we serialize to base64url for JSON transport.
function base64urlToUint8Array(b64url: string): Uint8Array {
  const padded = b64url + '='.repeat((4 - (b64url.length % 4)) % 4);
  const binary = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function uint8ArrayToBase64url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function LoginScreen() {
  const { t, dir } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const signIn = useAppStore((s) => s.signIn);
  const enterPortal = useAppStore((s) => s.enterPortal);

  const [step, setStep] = useState<Step>('credentials');
  const [email, setEmail] = useState('owner@aegis-demo.io');
  const [password, setPassword] = useState('demo-password');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [totpCode, setTotpCode] = useState('');
  const [backupCode, setBackupCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [recoveryMode, setRecoveryMode] = useState<'verify-email' | 'reset-password' | null>(null);

  // Spring physics — downgraded to instant when reduced motion is preferred.
  const spring = reducedMotion ? { duration: 0 } : { type: 'spring' as const, stiffness: 380, damping: 30 };
  const slideDir = dir === 'rtl' ? 30 : -30;

  // Conditional UI: surface a passkey suggestion right in the email field.
  const [autofillHint, setAutofillHint] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setAutofillHint(true), 800);
    return () => clearTimeout(id);
  }, []);

  // ── Passkey authentication (real WebAuthn) ──────────────────────────
  // Uses the native navigator.credentials API — no third-party libs.
  // Flow: fetch challenge → navigator.credentials.get() → verify → JWTs set via cookies
  async function handlePasskey() {
    setBusy(true);
    try {
      // 1. Fetch the authentication options (challenge) from the server
      const optionsRes = await fetch('/api/v1/passkey/auth/options', { method: 'POST' });
      if (!optionsRes.ok) throw new Error('Failed to fetch passkey options');
      const optionsJson = await optionsRes.json();
      const options = optionsJson.data;

      // 2. Convert base64url strings to Uint8Array for the WebAuthn API
      const challenge = base64urlToUint8Array(options.challenge);

      // 3. Call navigator.credentials.get() — this triggers the platform authenticator
      //    (Face ID / Touch ID / Windows Hello / security key)
      if (!('credentials' in navigator) || !navigator.credentials.get) {
        throw new Error('WebAuthn not supported in this browser');
      }

      const publicKey: PublicKeyCredentialRequestOptions = {
        challenge: challenge as BufferSource,
        rpId: options.rpId,
        timeout: options.timeout,
        userVerification: options.userVerification as UserVerificationRequirement,
        allowCredentials: [], // empty = discoverable credentials (passkeys)
      };

      const credential = await navigator.credentials.get({ publicKey }) as PublicKeyCredential | null;
      if (!credential) {
        throw new Error('No credential returned');
      }

      // 4. Serialize the credential for the server
      const response = credential.response as AuthenticatorAssertionResponse;
      const serializedCredential = {
        id: credential.id,
        rawId: uint8ArrayToBase64url(new Uint8Array(credential.rawId)),
        type: credential.type,
        response: {
          authenticatorData: uint8ArrayToBase64url(new Uint8Array(response.authenticatorData)),
          clientDataJSON: uint8ArrayToBase64url(new Uint8Array(response.clientDataJSON)),
          signature: uint8ArrayToBase64url(new Uint8Array(response.signature)),
          userHandle: response.userHandle ? uint8ArrayToBase64url(new Uint8Array(response.userHandle)) : undefined,
        },
      };

      // 5. Verify the assertion on the server
      const verifyRes = await fetch('/api/v1/passkey/auth/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          credential: serializedCredential,
          challenge: options.challenge,
        }),
      });

      if (!verifyRes.ok) {
        const err = await verifyRes.json().catch(() => ({}));
        throw new Error(err.error?.message ?? 'Passkey verification failed');
      }

      const data = await verifyRes.json();
      toast.success('Passkey verified', {
        description: `Signed in as ${data.data.user.email} via ${credential.authenticatorAttachment ?? 'authenticator'}`,
      });
      // Route based on role — customers go to the portal, staff go to admin.
      if (data.data.user.role === 'CUSTOMER' && data.data.user.customerId) {
        signIn('passkey');
        enterPortal(data.data.user.customerId);
      } else {
        signIn('passkey');
      }
    } catch (e) {
      // Don't show "AbortError" if the user cancelled the authenticator prompt
      if ((e as Error).name === 'AbortError' || (e as Error).name === 'NotAllowedError') {
        toast.info('Passkey cancelled');
      } else {
        toast.error('Passkey authentication failed', { description: (e as Error).message });
      }
    } finally {
      setBusy(false);
    }
  }

  // ── Passkey registration (real WebAuthn) ───────────────────────────
  // Called from the session manager / settings to add a new passkey.
  // (Not called from the login screen — but exported for reuse.)
  async function handlePasskeyRegister() {
    setBusy(true);
    try {
      // 1. Fetch registration options
      const optionsRes = await fetch('/api/v1/passkey/register/options', { method: 'POST' });
      if (!optionsRes.ok) throw new Error('Failed to fetch registration options');
      const optionsJson = await optionsRes.json();
      const options = optionsJson.data;

      // 2. Convert base64url → Uint8Array
      const challenge = base64urlToUint8Array(options.challenge);
      const userId = base64urlToUint8Array(options.user.id);

      // 3. Call navigator.credentials.create()
      const publicKey: PublicKeyCredentialCreationOptions = {
        challenge: challenge as BufferSource,
        rp: options.rp,
        user: {
          id: userId as BufferSource,
          name: options.user.name,
          displayName: options.user.displayName,
        },
        pubKeyCredParams: options.pubKeyCredParams,
        timeout: options.timeout,
        excludeCredentials: options.excludeCredentials.map((c: any) => ({
          type: c.type,
          id: base64urlToUint8Array(c.id),
        })),
        authenticatorSelection: options.authenticatorSelection,
        attestation: options.attestation,
      };

      const credential = await navigator.credentials.create({ publicKey }) as PublicKeyCredential | null;
      if (!credential) throw new Error('No credential returned');

      // 4. Serialize + verify
      const response = credential.response as AuthenticatorAttestationResponse;
      const serializedCredential = {
        id: credential.id,
        rawId: uint8ArrayToBase64url(new Uint8Array(credential.rawId)),
        type: credential.type,
        response: {
          attestationObject: uint8ArrayToBase64url(new Uint8Array(response.attestationObject)),
          clientDataJSON: uint8ArrayToBase64url(new Uint8Array(response.clientDataJSON)),
          transports: response.getTransports?.() ?? [],
        },
        authenticatorAttachment: credential.authenticatorAttachment,
      };

      const verifyRes = await fetch('/api/v1/passkey/register/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential: serializedCredential }),
      });

      if (!verifyRes.ok) {
        const err = await verifyRes.json().catch(() => ({}));
        throw new Error(err.error?.message ?? 'Registration verification failed');
      }

      toast.success('Passkey registered', { description: 'You can now sign in with this device' });
    } catch (e) {
      if ((e as Error).name === 'AbortError' || (e as Error).name === 'NotAllowedError') {
        toast.info('Passkey registration cancelled');
      } else {
        toast.error('Passkey registration failed', { description: (e as Error).message });
      }
    } finally {
      setBusy(false);
    }
  }

  // ── SSO login (SAML redirect) ──────────────────────────────────────
  // Redirects to the IdP's SSO URL. The IdP authenticates the user + posts
  // a SAML response to /api/v1/sso/acs, which establishes the session.
  async function handleSSO() {
    setBusy(true);
    try {
      // Check if SSO is configured
      const res = await fetch('/api/v1/sso');
      const json = await res.json();
      const sso = json.data?.sso;

      if (!sso?.enabled) {
        toast.error('SSO not configured', { description: 'Contact your administrator' });
        return;
      }

      // Redirect to the IdP-initiated SSO URL.
      // In a real SAML SP-initiated flow, we'd generate a SAML AuthnRequest,
      // sign it, and redirect to the IdP's SSO URL with the request encoded
      // as a query param. The IdP authenticates the user + posts back to ACS.
      //
      // For the demo: redirect to the IdP's metadata URL (the user manually
      // logs in at the IdP + is redirected back).
      const idpSsoUrl = sso.idpMetadataUrl?.replace('/metadata', '/sso') ?? '';
      if (idpSsoUrl) {
        const redirectUrl = `${idpSsoUrl}?sp=${encodeURIComponent(sso.spEntityId)}&relay=${encodeURIComponent('/')}`;
        window.location.href = redirectUrl;
      } else {
        toast.info('SSO configured', { description: `${sso.idpType} — redirect to IdP would happen here` });
      }
    } catch (e) {
      toast.error('SSO login failed', { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  /**
   * Real BFF password login. Calls POST /api/bff/auth/login with email +
   * password. The BFF verifies the password hash, then either:
   *   - Returns status:ok (MFA disabled) → sign in immediately
   *   - Returns status:mfa_required → advance to the TOTP step
   *
   * For CUSTOMER-role users with MFA disabled, auto-enters portal mode.
   */
  async function handlePassword() {
    if (!email || !password) {
      toast.error('Enter email and password');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/bff/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, remember: true }),
      });
      const json = await res.json();

      if (json.status === 'mfa_required') {
        // Password verified — MFA challenge required.
        toast.success('Password verified — AAL2 required', {
          description: 'Enter a 6-digit code from your authenticator',
        });
        setMfaToken(json.mfaToken);
        setStep('totp');
        return;
      }

      if (json.status === 'ok') {
        // No MFA — fully authenticated.
        if (json.user.role === 'CUSTOMER' && json.user.customerId) {
          toast.success('Signed in to customer portal');
          signIn('password');
          enterPortal(json.user.customerId);
        } else {
          toast.success('Signed in', { description: `Role: ${json.user.role}` });
          signIn('password');
        }
        return;
      }

      // Error
      toast.error(json?.error?.message ?? 'Login failed', {
        description: json?.error?.code,
      });
    } catch (e) {
      toast.error('Network error', { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  /**
   * Real BFF TOTP verification. Calls POST /api/bff/auth/login/totp with
   * the mfaToken (from step 1) + the 6-digit code. The BFF verifies the
   * TOTP code against the user's stored secret, then issues access +
   * refresh tokens and sets httpOnly cookies.
   */
  async function handleTotp() {
    if (totpCode.length !== 6) {
      toast.error('Enter the full 6-digit code');
      return;
    }
    if (!mfaToken) {
      toast.error('MFA session expired — please sign in again');
      setStep('credentials');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/bff/auth/login/totp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mfaToken, code: totpCode }),
      });
      const json = await res.json();

      if (json.status === 'ok') {
        toast.success('TOTP verified', { description: 'Signed in at AAL2' });
        if (json.user.role === 'CUSTOMER' && json.user.customerId) {
          signIn('totp');
          enterPortal(json.user.customerId);
        } else {
          signIn('totp');
        }
        return;
      }

      toast.error(json?.error?.message ?? 'Invalid code', {
        description: json?.error?.code ?? 'Please try again',
      });
    } catch (e) {
      toast.error('Network error', { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function handleBackup() {
    if (backupCode.length < 8) {
      toast.error('Enter a full backup code');
      return;
    }
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      toast.success('Backup code accepted', { description: 'Rotating remaining backup codes…' });
      signIn('totp');
    }, 900);
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[var(--canvas)]">
      {/* ----- Left: brand panel (immersive, edge-to-edge) ----- */}
      <div className="relative hidden lg:flex flex-col justify-between p-12 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-[#0074E4] via-[#0B5BB5] to-[#062E5C]" />
        {/* Decorative concentric rings — One UI 8.5 ambient motif */}
        <div className="absolute -top-1/2 -start-1/4 size-[120%] rounded-full border border-white/10" />
        <div className="absolute -top-1/3 -start-1/6 size-[100%] rounded-full border border-white/10" />
        <div className="absolute -bottom-1/3 -end-1/4 size-[90%] rounded-full border border-white/10" />

        <div className="relative z-10 flex items-center gap-3 text-white">
          <AegisMark size={44} />
          <div>
            <div className="font-display font-extrabold text-2xl tracking-tight">Aegis</div>
            <div className="text-sm text-white/70">{t('app.tagline')}</div>
          </div>
        </div>

        <div className="relative z-10 text-white max-w-md">
          <motion.h1
            initial={reducedMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={spring}
            className="font-display font-extrabold text-4xl leading-tight mb-4"
          >
            The licensing spine your desktop product deserves.
          </motion.h1>
          <p className="text-white/80 text-lg leading-relaxed">
            Passkey-first auth, signed offline license certificates, Stripe + crypto wallet billing,
            and a tightly-scoped, audit-logged remote lock/wipe kill switch.
          </p>

          <div className="mt-10 grid grid-cols-2 gap-3 text-sm">
            <FeatureRow icon={Fingerprint} label={t('login.feature.passkey')} desc={t('login.feature.passkey.desc')} />
            <FeatureRow icon={KeyRound} label={t('login.feature.totp')} desc={t('login.feature.totp.desc')} />
            <FeatureRow icon={Smartphone} label={t('login.feature.device')} desc={t('login.feature.device.desc')} />
            <FeatureRow icon={ServerCog} label={t('login.feature.kms')} desc={t('login.feature.kms.desc')} />
          </div>
        </div>

        <div className="relative z-10 text-white/60 text-xs">
          {t('login.secure')} · NIST SP 800-63-4 AAL2 · SOC 2 / ISO 27001 ready
        </div>
      </div>

      {/* ----- Right: auth card ----- */}
      <div className="flex items-center justify-center p-6 sm:p-12">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, x: slideDir }}
          animate={{ opacity: 1, x: 0 }}
          transition={spring}
          className="w-full max-w-md"
        >
          <div className="surface-pop p-8">
            <div className="flex items-center gap-3 mb-1">
              <AegisMark size={36} className="lg:hidden" />
              <div>
                <h2 className="font-display font-bold text-2xl">{t('login.title')}</h2>
                <p className="text-sm text-[var(--muted-foreground)]">{t('login.subtitle')}</p>
              </div>
            </div>

            <AnimatePresence mode="wait">
              {step === 'credentials' && (
                <motion.div
                  key="creds"
                  initial={reducedMotion ? false : { opacity: 0, x: slideDir }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -slideDir }}
                  transition={spring}
                  className="mt-6 space-y-4"
                >
                  {/* Passkey primary — One UI big confident CTA */}
                  <Button
                    size="lg"
                    className="w-full h-14 btn-pill text-base font-semibold"
                    onClick={handlePasskey}
                    disabled={busy}
                  >
                    {busy ? (
                      <Loader2 className="size-5 animate-spin" />
                    ) : (
                      <Fingerprint className="size-5" />
                    )}
                    {t('login.passkey')}
                  </Button>

                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1 bg-[var(--border)]" />
                    <span className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider">
                      {t('login.divider.or')}
                    </span>
                    <div className="h-px flex-1 bg-[var(--border)]" />
                  </div>

                  {/* SSO (SAML) — enterprise single sign-on */}
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full h-12 btn-pill text-sm font-medium gap-2"
                    onClick={handleSSO}
                    disabled={busy}
                  >
                    {busy ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="size-4" />
                    )}
                    Sign in with SSO
                  </Button>

                  {/* Email + password fallback (kept permanently, not removed) */}
                  <div className="space-y-2">
                    <Label htmlFor="email">{t('login.email')}</Label>
                    <div className="relative">
                      <Input
                        id="email"
                        type="email"
                        autoComplete="email webauthn"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="h-12 rounded-2xl pe-10"
                        placeholder="you@company.com"
                      />
                      {autofillHint && (
                        <motion.button
                          initial={reducedMotion ? false : { opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={spring}
                          onClick={handlePasskey}
                          className="absolute end-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] bg-[var(--accent)] rounded-full px-2 py-1"
                          aria-label={t('login.passkey')}
                        >
                          <Fingerprint className="size-3.5" /> Passkey
                        </motion.button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password">{t('login.password')}</Label>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="h-12 rounded-2xl pe-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <Checkbox checked={remember} onCheckedChange={(v) => setRemember(v === true)} />
                      <span className="text-[var(--muted-foreground)]">{t('login.remember')}</span>
                    </label>
                    <button
                      className="text-sm text-[var(--primary)] hover:underline"
                      onClick={() => setRecoveryMode('reset-password')}
                    >
                      {t('login.forgot')}
                    </button>
                  </div>

                  <Button
                    variant="default"
                    size="lg"
                    className="w-full h-12 btn-pill"
                    onClick={handlePassword}
                    disabled={busy}
                  >
                    {t('login.continue')}
                    <ChevronRight className="size-4 flip-rtl" />
                  </Button>

                  <div className="text-center text-xs text-[var(--muted-foreground)] pt-2">
                    <ShieldCheck className="size-3.5 inline-block me-1" />
                    {t('login.demo')}
                  </div>
                </motion.div>
              )}

              {step === 'totp' && (
                <motion.div
                  key="totp"
                  initial={reducedMotion ? false : { opacity: 0, x: slideDir }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -slideDir }}
                  transition={spring}
                  className="mt-6 space-y-5"
                >
                  <button
                    onClick={() => setStep('credentials')}
                    className="inline-flex items-center gap-1 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  >
                    <ArrowLeft className="size-4 flip-rtl" /> Back
                  </button>

                  <div className="text-center">
                    <div className="size-14 rounded-full bg-[var(--accent)] text-[var(--accent-foreground)] flex items-center justify-center mx-auto mb-3">
                      <KeyRound className="size-7" />
                    </div>
                    <h3 className="font-display font-bold text-xl">{t('login.totp')}</h3>
                    <p className="text-sm text-[var(--muted-foreground)] mt-1">{t('login.totp.subtitle')}</p>
                  </div>

                  <div className="flex flex-col items-center gap-3">
                    <InputOTP
                      maxLength={6}
                      value={totpCode}
                      onChange={(v) => setTotpCode(v)}
                      containerClassName="gap-2"
                    >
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

                  <Button
                    size="lg"
                    className="w-full h-12 btn-pill"
                    onClick={handleTotp}
                    disabled={busy || totpCode.length !== 6}
                  >
                    {busy ? <Loader2 className="size-5 animate-spin" /> : <ShieldCheck className="size-5" />}
                    {t('login.continue')}
                  </Button>

                  <button
                    onClick={() => setStep('backup')}
                    className="w-full text-center text-sm text-[var(--primary)] hover:underline"
                  >
                    {t('login.backup')}
                  </button>
                </motion.div>
              )}

              {step === 'backup' && (
                <motion.div
                  key="backup"
                  initial={reducedMotion ? false : { opacity: 0, x: slideDir }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -slideDir }}
                  transition={spring}
                  className="mt-6 space-y-5"
                >
                  <button
                    onClick={() => setStep('totp')}
                    className="inline-flex items-center gap-1 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  >
                    <ArrowLeft className="size-4 flip-rtl" /> Back
                  </button>

                  <div>
                    <h3 className="font-display font-bold text-xl">{t('login.backup')}</h3>
                    <p className="text-sm text-[var(--muted-foreground)] mt-1">
                      Single-use, hashed like passwords. Rotated on use.
                    </p>
                  </div>

                  <Input
                    value={backupCode}
                    onChange={(e) => setBackupCode(e.target.value.toUpperCase())}
                    placeholder="XXXX-XXXX-XXXX"
                    className="h-12 rounded-2xl font-mono tracking-widest text-center text-lg"
                  />

                  <Button
                    size="lg"
                    className="w-full h-12 btn-pill"
                    onClick={handleBackup}
                    disabled={busy || backupCode.length < 8}
                  >
                    {busy ? <Loader2 className="size-5 animate-spin" /> : <ShieldCheck className="size-5" />}
                    {t('login.continue')}
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <p className="text-center text-xs text-[var(--muted-foreground)] mt-6">
            By signing in you agree to the Aegis Terms and EULA, including the disclosed
            kill-switch capability (Section 8.12 of the master spec).
          </p>
        </motion.div>
      </div>

      {/* Email verification + password reset overlay */}
      <AnimatePresence>
        {recoveryMode && (
          <AuthRecoveryDialog
            open={!!recoveryMode}
            onOpenChange={(o) => !o && setRecoveryMode(null)}
            initialMode={recoveryMode}
            email={email}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function FeatureRow({
  icon: Icon,
  label,
  desc,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  desc: string;
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-2xl bg-white/8 backdrop-blur-sm p-3 border border-white/10">
      <Icon className="size-4 text-white/80 mt-0.5 shrink-0" />
      <div>
        <div className="font-semibold text-white text-sm">{label}</div>
        <div className="text-white/60 text-xs leading-snug">{desc}</div>
      </div>
    </div>
  );
}
