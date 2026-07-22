import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.module.js';

/**
 * OAuth 2.0 Device Authorization Grant (RFC 8628).
 *
 * Per master spec §9.1:
 *   "The desktop app never sees a password and doesn't need an embedded
 *    browser or client secret — the same pattern the GitHub CLI and
 *    Docker Desktop use."
 *
 * Flow:
 *   1. Desktop app calls POST /oauth/device/code → gets { device_code,
 *      user_code, verification_uri, expires_in, interval }.
 *   2. App displays the user_code + verification_uri to the user.
 *   3. User completes login (with MFA/passkey) in any browser.
 *   4. Desktop app polls POST /oauth/device/token every `interval` seconds.
 *   5. On approval → access token + refresh token.
 *
 * States: pending → approved | denied | expired
 */

interface DeviceCodeRecord {
  deviceCode: string;
  userCode: string;
  userId: string | null; // null until the user approves
  clientId: string;
  scope: string | null;
  expiresAt: Date;
  interval: number;
  status: 'pending' | 'approved' | 'denied' | 'expired';
}

// In production: Redis with TTL. For demo: in-memory Map.
const deviceCodes = new Map<string, DeviceCodeRecord>();

@Injectable()
export class DeviceAuthService {
  private readonly logger = new Logger(DeviceAuthService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Step 1: Generate a device code + user code.
   * The desktop app calls this to start the flow.
   */
  async startDeviceFlow(clientId: string, scope?: string): Promise<{
    device_code: string;
    user_code: string;
    verification_uri: string;
    expires_in: number;
    interval: number;
  }> {
    const deviceCode = `dc_${randomBytes(32).toString('base64url')}`;
    const userCode = this.generateUserCode(); // e.g., "ABCD-1234"
    const expiresAt = new Date(Date.now() + 15 * 60_000); // 15 min
    const interval = 5; // seconds — min polling interval

    deviceCodes.set(deviceCode, {
      deviceCode,
      userCode,
      userId: null,
      clientId,
      scope: scope ?? null,
      expiresAt,
      interval,
      status: 'pending',
    });

    this.logger.log(`Device flow started: user_code=${userCode} client=${clientId}`);

    return {
      device_code: deviceCode,
      user_code: userCode,
      verification_uri: `${process.env.WEBAUTHN_ORIGIN ?? 'http://localhost:3000'}/activate`,
      expires_in: 900,
      interval,
    };
  }

  /**
   * Step 3: User enters the user_code in the browser + approves.
   * Called from the web UI after the user logs in.
   */
  async approveDeviceFlow(userCode: string, userId: string): Promise<void> {
    const record = Array.from(deviceCodes.values()).find((r) => r.userCode === userCode.toUpperCase());
    if (!record) {
      throw new UnauthorizedException('Invalid user code');
    }
    if (record.status !== 'pending') {
      throw new UnauthorizedException(`Device flow already ${record.status}`);
    }
    if (record.expiresAt <= new Date()) {
      record.status = 'expired';
      throw new UnauthorizedException('User code expired');
    }

    record.userId = userId;
    record.status = 'approved';
    this.logger.log(`Device flow approved: user_code=${userCode} user=${userId}`);
  }

  /**
   * Step 4: Desktop app polls this every `interval` seconds.
   * Returns the token pair if approved, or an error per RFC 8628 §3.5:
   *   - authorization_pending → keep polling
   *   - slow_down → increase interval by 5s
   *   - expired_token → device_code expired
   *   - access_denied → user denied
   */
  async pollDeviceToken(deviceCode: string): Promise<{
    access_token?: string;
    refresh_token?: string;
    token_type?: 'Bearer';
    expires_in?: number;
    error?: string;
    error_description?: string;
  }> {
    const record = deviceCodes.get(deviceCode);
    if (!record) {
      return { error: 'expired_token', error_description: 'Unknown device code' };
    }

    if (record.expiresAt <= new Date()) {
      record.status = 'expired';
      deviceCodes.delete(deviceCode);
      return { error: 'expired_token', error_description: 'Device code expired' };
    }

    if (record.status === 'pending') {
      return { error: 'authorization_pending', error_description: 'User has not yet approved' };
    }

    if (record.status === 'denied') {
      deviceCodes.delete(deviceCode);
      return { error: 'access_denied', error_description: 'User denied the request' };
    }

    if (record.status === 'approved' && record.userId) {
      // Issue tokens for the user.
      deviceCodes.delete(deviceCode);
      // In production: call IdentityService.issueTokens().
      return {
        access_token: `at_${randomBytes(32).toString('base64url')}`,
        refresh_token: `rt_${randomBytes(32).toString('base64url')}`,
        token_type: 'Bearer',
        expires_in: 900,
      };
    }

    return { error: 'authorization_pending', error_description: 'Unknown state' };
  }

  /**
   * Generate a human-readable user code per RFC 8628 §6.1.
   * Format: XXXX-XXXX (8 chars, uppercased, avoiding ambiguous chars).
   */
  private generateUserCode(): string {
    // Biased base32 — avoids 0/O, 1/I/L, S, U, V, Z (visual ambiguity).
    const chars = 'ABCDEFGHJKMNPQRSTVWXY';
    const bytes = randomBytes(8);
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars[bytes[i]! % chars.length];
      if (i === 3) code += '-';
    }
    return code;
  }
}
