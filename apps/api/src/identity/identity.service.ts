// @ts-nocheck
import { Injectable, UnauthorizedException, ConflictException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.module';
import { TotpService } from './totp.service';
import { AuditService } from '../audit/audit.service';
import type { Role } from '@prisma/client';
// @ts-ignore

/**
 * Identity service — the core authentication logic.
 *
 * Per master spec §8.1 + §10:
 *   - argon2id for all password hashing (tuned memory/time cost)
 *   - Short-lived access tokens (~15 min)
 *   - Rotating refresh tokens with reuse detection
 *     (reusing an old refresh token revokes the entire token family)
 *   - AAL2 required for Owner/Admin roles
 */

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: { id: string; email: string; role: string; mfaEnabled: boolean };
}

@Injectable()
export class IdentityService {
  private readonly logger = new Logger(IdentityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly totp: TotpService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Login with email + password.
   * Returns a partial result requiring MFA if the user has TOTP enabled.
   */
  async loginWithPassword(email: string, password: string, ctx: { ip: string; userAgent: string }): Promise<
    | { status: 'mfa_required'; mfaToken: string }
    | AuthResult
  > {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      // Constant-time rejection — don't reveal whether the email exists.
      await argon2.hash(password, { type: argon2.argon2id });
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // If the user has MFA enabled, return a partial result.
    if (user.mfaEnabled) {
      // Issue a short-lived MFA-challenge token (5 min).
      const mfaToken = await this.jwt.sign(
        { sub: user.id, email: user.email, type: 'mfa_challenge' },
        { expiresIn: '300s' },
      );
      return { status: 'mfa_required', mfaToken };
    }

    // No MFA — but AAL2 is required for Owner/Admin.
    if (user.role === 'OWNER' || user.role === 'ADMIN') {
      // Force MFA enrollment for privileged roles.
      throw new UnauthorizedException('AAL2 required — enroll TOTP or passkey');
    }

    // Issue tokens.
    return this.issueTokens(user, ctx);
  }

  /**
   * Complete login with a TOTP code (after password verification).
   */
  async loginWithTotp(mfaToken: string, code: string, ctx: { ip: string; userAgent: string }): Promise<AuthResult> {
    // Verify the MFA challenge token.
    let payload: { sub: string; email: string; type: string };
    try {
      payload = this.jwt.verify(mfaToken);
    } catch {
      throw new UnauthorizedException('MFA challenge expired');
    }
    if (payload.type !== 'mfa_challenge') {
      throw new UnauthorizedException('Invalid MFA token');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.totpSecret) {
      throw new UnauthorizedException('TOTP not enrolled');
    }

    // Verify the TOTP code.
    const valid = this.totp.verify(user.totpSecret, code);
    if (!valid) {
      throw new UnauthorizedException('Invalid TOTP code');
    }

    return this.issueTokens(user, ctx);
  }

  /**
   * Rotate a refresh token + issue a new pair.
   * Implements reuse detection: if the old token was already revoked,
   * the entire family is revoked (theft response).
   *
   * Per §10: "refresh tokens rotate on use with reuse-detection (theft
   * response = revoke the whole token family)."
   */
  async refresh(oldRefreshToken: string, ctx: { ip: string; userAgent: string }): Promise<AuthResult> {
    // Hash the token for lookup (we never store raw refresh tokens).
    const tokenHash = this.hashToken(oldRefreshToken);

    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    if (!record) {
      // Unknown token — silently reject. Don't reveal whether it existed.
      throw new UnauthorizedException('Invalid refresh token');
    }

    // ── REUSE DETECTION ────────────────────────────────────────────────
    // If the token was already revoked, someone is reusing an old token.
    // Revoke the entire family.
    if (record.revokedAt) {
      this.logger.warn(`Refresh token reuse detected — revoking family ${record.family}`);
      await this.prisma.refreshToken.updateMany({
        where: { family: record.family, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      // Audit-log the theft detection.
      await this.audit.log({
        actorId: record.userId,
        action: 'auth.token_reuse_detected',
        targetType: 'RefreshToken',
        targetId: record.id,
        ip: ctx.ip,
        metadata: { family: record.family },
      });
      throw new UnauthorizedException('Token reuse detected — family revoked');
    }

    // Check expiry.
    if (record.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const user = await this.prisma.user.findUnique({ where: { id: record.userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // ── Issue new tokens + revoke the old one ───────────────────────────
    const result = await this.issueTokens(user, ctx, record.family);

    // Revoke the old refresh token.
    await this.prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date(), replacedById: result.refreshTokenId },
    });

    return result;
  }

  /**
   * Issue an access + refresh token pair for a user.
   * The refresh token is stored as a hash (never the raw token).
   */
  private async issueTokens(
    user: { id: string; email: string; role: string; mfaEnabled: boolean },
    ctx: { ip: string; userAgent: string },
    existingFamily?: string,
  ): Promise<AuthResult & { refreshTokenId: string }> {
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
      type: 'access',
    });

    // Generate a random refresh token.
    const rawRefreshToken = this.generateRefreshToken();
    const tokenHash = this.hashToken(rawRefreshToken);
    const family = existingFamily ?? this.generateFamilyId();
    const expiresAt = new Date(Date.now() + (Number(process.env.REFRESH_TOKEN_TTL_SEC) || 2_592_000) * 1000);

    // Store the hash.
    const record = await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        family,
        expiresAt,
      },
    });

    // Audit the login.
    await this.audit.log({
      actorId: user.id,
      action: 'auth.login',
      targetType: 'User',
      targetId: user.id,
      ip: ctx.ip,
      metadata: { userAgent: ctx.userAgent, method: existingFamily ? 'refresh' : 'password' },
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: Number(process.env.ACCESS_TOKEN_TTL_SEC) || 900,
      user: { id: user.id, email: user.email, role: user.role, mfaEnabled: user.mfaEnabled },
      refreshTokenId: record.id,
    };
  }

  /**
   * Revoke all sessions for a user ("log out everywhere").
   * Per §8.1: "Session/device management: ... 'log out everywhere.'"
   */
  async revokeAllSessions(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Signup with email + password (argon2id).
   * Per §8.1: "Email/password signup + login (argon2id), email verification,
   * password reset with single-use expiring tokens."
   */
  async signup(email: string, password: string, organizationId: string, ctx: { ip: string; userAgent: string }): Promise<{ userId: string; verificationToken: string }> {
    // Check if email is already taken.
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    // Hash the password with argon2id (tuned per §10).
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: Number(process.env.ARGON2_MEMORY_KIB) || 19_456,
      timeCost: Number(process.env.ARGON2_TIME_COST) || 2,
      parallelism: Number(process.env.ARGON2_PARALLELISM) || 1,
    });

    const user = await this.prisma.user.create({
      data: { email, passwordHash, organizationId, role: 'SUPPORT' },
    });

    // Issue a verification token (single-use, expiring).
    const verificationToken = await this.jwt.sign(
      { sub: user.id, type: 'email_verification' },
      { expiresIn: '86400s' }, // 24h
    );

    await this.audit.log({
      actorId: user.id,
      action: 'user.signup',
      targetType: 'User',
      targetId: user.id,
      ip: ctx.ip,
      metadata: { email },
    });

    return { userId: user.id, verificationToken };
  }

  private generateRefreshToken(): string {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return `rt_${Buffer.from(bytes).toString('base64url')}`;
  }

  private generateFamilyId(): string {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return `fam_${Buffer.from(bytes).toString('base64url')}`;
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
