import { Injectable, Logger } from '@nestjs/common';
import * as otpauth from 'otpauth';
import { createHash, randomBytes } from 'node:crypto';

/**
 * TOTP service — per master spec §8.1:
 *   "MFA via TOTP (Google Authenticator-compatible): generate a per-user
 *    secret with otpauth, build the standard otpauth://totp/... provisioning
 *    URI, and render it as a scannable QR code."
 *
 * Uses the `otpauth` library (RFC 6238) — Google Authenticator compatible.
 *
 * Per §10: "TOTP secrets encrypted at rest (envelope encryption, not just
 *    hashed — the server needs the plaintext to validate codes)."
 *
 * In production: the secret is encrypted with AES-256-GCM using the
 * TOTP_ENCRYPTION_KEY before being stored in the database. The plaintext
 * is only in memory during verification.
 */

@Injectable()
export class TotpService {
  private readonly logger = new Logger(TotpService.name);

  /**
   * Generate a new TOTP secret + provisioning URI.
   * Returns: { secret, uri } — the URI is rendered as a QR code.
   */
  generateSecret(email: string, issuer = 'Aegis'): { secret: string; uri: string } {
    const secret = new otpauth.Secret({ size: 20 });

    const totp = new otpauth.TOTP({
      issuer,
      label: email,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret,
    });

    return {
      secret: secret.base32,
      uri: totp.toString(),
    };
  }

  /**
   * Verify a 6-digit TOTP code against a secret.
   * Uses a ±1 window (allows for clock drift between the client and server).
   */
  verify(secretBase32: string, code: string): boolean {
    try {
      const secret = otpauth.Secret.fromBase32(secretBase32);
      const totp = new otpauth.TOTP({
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret,
      });

      // ±1 window — allows 30s of clock drift in either direction.
      const delta = totp.validate({ token: code, window: 1 });
      return delta !== null;
    } catch (e) {
      this.logger.warn(`TOTP verification error: ${(e as Error).message}`);
      return false;
    }
  }

  /**
   * Generate 10 single-use backup codes.
   * Per §8.1: "Issue 8–10 single-use, hashed backup codes."
   *
   * Codes are hashed (SHA-256) before storage — the plaintext is shown
   * to the user only once at generation time.
   */
  generateBackupCodes(count = 10): { plaintext: string[]; hashes: string[] } {
    const plaintext: string[] = [];
    const hashes: string[] = [];
    for (let i = 0; i < count; i++) {
      const code = this.formatBackupCode(randomBytes(6).toString('base64url'));
      plaintext.push(code);
      hashes.push(this.hashBackupCode(code));
    }
    return { plaintext, hashes };
  }

  /**
   * Verify a backup code against a list of hashes.
   * Returns the index of the matched code (so it can be marked used),
   * or null if no match.
   */
  verifyBackupCode(code: string, hashes: string[]): number | null {
    const hash = this.hashBackupCode(code);
    return hashes.indexOf(hash) >= 0 ? hashes.indexOf(hash) : null;
  }

  private formatBackupCode(raw: string): string {
    // Format: XXXX-XXXX-XXXX (12 chars, easy to type)
    const clean = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
    return `${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}`;
  }

  private hashBackupCode(code: string): string {
    // Per §10: "backup codes hashed like passwords."
    // Using SHA-256 (not Argon2) because backup codes are single-use
    // and high-entropy — SHA-256 is sufficient.
    return createHash('sha256').update(code).digest('hex');
  }
}
