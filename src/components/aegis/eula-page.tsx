'use client';

import { Shield, AlertTriangle, FileText, Lock, Eraser } from 'lucide-react';
import { useLocale } from '@/components/aegis/locale-provider';
import { AegisMark } from '@/components/aegis/aegis-mark';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

/**
 * EULA / Terms of Service — per master spec §8.12:
 *   "Disclose the capability in [[COMPANY_NAME]]'s EULA/Terms of Service —
 *    don't ship a silent kill switch; tell customers upfront that tampering
 *    triggers this. Disclosure is both the ethical baseline and meaningfully
 *    better legal footing."
 *
 * This page discloses:
 *   1. The remote lock/wipe capability
 *   2. What "wipe" means (and doesn't mean)
 *   3. The tamper signals that can trigger it
 *   4. The appeal path
 */

export function EulaPage() {
  const { t } = useLocale();

  return (
    <div className="min-h-screen bg-[var(--canvas)]">
      <header className="glass-bar border-b border-[var(--border)] sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <AegisMark size={32} />
          <div>
            <div className="font-display font-bold text-lg leading-none">Aegis</div>
            <div className="text-[10px] text-[var(--muted-foreground)]">EULA & Terms of Service</div>
          </div>
          <div className="flex-1" />
          <Button variant="ghost" className="rounded-full" onClick={() => window.history.back()}>
            ← Back
          </Button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <section>
          <h1 className="font-display font-extrabold text-3xl mb-2">End User License Agreement</h1>
          <p className="text-sm text-[var(--muted-foreground)]">Last updated: July 22, 2026</p>
        </section>

        {/* Kill switch disclosure — the critical section per §8.12 */}
        <section className="surface-card p-6 border-2 border-[color-mix(in_oklch,var(--warning)_30%,transparent)]">
          <div className="flex items-start gap-3 mb-4">
            <div className="size-10 rounded-2xl bg-[color-mix(in_oklch,var(--warning)_14%,transparent)] text-[var(--warning)] grid place-items-center shrink-0">
              <AlertTriangle className="size-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-xl">Remote Lock & Wipe Disclosure</h2>
              <p className="text-sm text-[var(--muted-foreground)] mt-1">
                Per Section 8.12 of our platform specification, we disclose the kill-switch capability upfront.
              </p>
            </div>
          </div>

          <div className="space-y-4 text-sm leading-relaxed">
            <p>
              <strong>What we can do:</strong> If we detect tampering with the software license — including
              signature verification failure, integrity mismatch, debugger attachment, or implausible
              fingerprint fanout — we may remotely <strong>lock</strong> the application (restricting
              functionality) or <strong>wipe</strong> the local license state (requiring re-activation).
            </p>

            <p>
              <strong>What "wipe" means:</strong> The wipe command deletes only the application's own local
              license certificate, cached authentication tokens, and local configuration data. It does
              <strong> NOT</strong> delete your documents, other applications, or any data outside the
              licensed application's own sandbox.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 my-4">
              <div className="rounded-2xl p-3 bg-[color-mix(in_oklch,var(--success)_8%,transparent)]">
                <div className="text-xs uppercase tracking-wider text-[var(--success)] font-semibold mb-1.5 flex items-center gap-1.5">
                  <Lock className="size-3.5" /> What gets deleted
                </div>
                <ul className="text-xs space-y-1 text-[var(--foreground)]">
                  <li>✓ Local license certificate</li>
                  <li>✓ Cached access + refresh tokens</li>
                  <li>✓ Local license configuration</li>
                </ul>
              </div>
              <div className="rounded-2xl p-3 bg-[color-mix(in_oklch,var(--destructive)_8%,transparent)]">
                <div className="text-xs uppercase tracking-wider text-[var(--destructive)] font-semibold mb-1.5 flex items-center gap-1.5">
                  <Eraser className="size-3.5" /> What NEVER gets touched
                </div>
                <ul className="text-xs space-y-1 text-[var(--muted-foreground)]">
                  <li>✗ Your documents and files</li>
                  <li>✗ Other applications</li>
                  <li>✗ Operating system files</li>
                  <li>✗ Any data outside the app's sandbox</li>
                </ul>
              </div>
            </div>

            <p>
              <strong>Escalation ladder:</strong> We follow a graduated response — Flag (logged, no visible
              effect) → Warn (in-app notice, app still works) → Lock (app refuses to run, instantly
              reversible) → Wipe (requires explicit admin action, dual control by default). We do not
              automate wipe off a single heuristic.
            </p>

            <p>
              <strong>Appeal path:</strong> If your installation was locked or wiped incorrectly, contact
              our support team. We will reinstate your access without requiring you to re-purchase the
              license. Email <code className="font-mono">support@aegis-demo.io</code> or submit a ticket
              from the customer portal.
            </p>
          </div>
        </section>

        <section className="surface-card p-6 space-y-4">
          <h2 className="font-display font-bold text-xl flex items-center gap-2">
            <FileText className="size-5" /> General Terms
          </h2>
          <div className="space-y-3 text-sm leading-relaxed text-[var(--muted-foreground)]">
            <p>
              <strong>1. License Grant.</strong> Subject to your compliance with these terms and active
              license status, we grant you a limited, non-exclusive, non-transferable license to use the
              software for the duration of your subscription.
            </p>
            <p>
              <strong>2. Restrictions.</strong> You may not reverse engineer, redistribute, or circumvent
              the license validation system. Tampering with the license certificate, SDK integrity, or
              authentication tokens may result in immediate suspension.
            </p>
            <p>
              <strong>3. Data Processing.</strong> We process hardware fingerprints (SHA-256 hashed — raw
              identifiers never leave your machine), usage telemetry (for metered features), and authentication
              data. See our Privacy Policy for details.
            </p>
            <p>
              <strong>4. Termination.</strong> Upon license expiration or revocation, you must cease use of
              the software. We may remotely disable the software as described in the Remote Lock &amp; Wipe
              section above.
            </p>
            <p>
              <strong>5. Disclaimer.</strong> The software is provided "as is" without warranty of any kind.
              We are not liable for data loss resulting from license suspension, including wipe commands
              executed on legitimate installations.
            </p>
          </div>
        </section>

        <section className="surface-card p-6">
          <h2 className="font-display font-bold text-xl flex items-center gap-2 mb-4">
            <Shield className="size-5" /> Security Commitments
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { label: 'Password hashing', value: 'Argon2id (tuned)' },
              { label: 'License signing', value: 'Ed25519 (KMS-backed)' },
              { label: 'Transport security', value: 'TLS 1.3 + HSTS' },
              { label: 'Auth level', value: 'NIST AAL2 (passkey/TOTP)' },
              { label: 'Audit log', value: 'Append-only, tamper-evident' },
              { label: 'PII at rest', value: 'Column-level encrypted' },
              { label: 'Compliance target', value: 'SOC 2 Type II / ISO 27001' },
              { label: 'Webhook verification', value: 'HMAC-SHA256 signed' },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between text-sm">
                <span className="text-[var(--muted-foreground)]">{item.label}</span>
                <Badge variant="outline" className="rounded-full font-mono text-xs">{item.value}</Badge>
              </div>
            ))}
          </div>
        </section>

        <p className="text-center text-xs text-[var(--muted-foreground)] pb-8">
          This EULA is disclosed per Section 8.12 of the Aegis platform specification.
          <br />
          Questions? Email <code className="font-mono">support@aegis-demo.io</code>
        </p>
      </main>
    </div>
  );
}
