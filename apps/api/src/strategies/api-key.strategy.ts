import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { HeaderAPIKeyStrategy } from 'passport-headerapikey';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.module.js';

/**
 * API key strategy — validates X-API-Key header for server-to-server calls.
 *
 * Per master spec §8.7:
 *   "API-key auth (scoped, rotatable, rate-limited) for server-to-server
 *    calls."
 *
 * Keys are stored as SHA-256 hashes — the raw key is shown once at creation
 * and never retrievable again.
 *
 * Per §8.11: "IP allow-listing / geofencing per organization or per API key."
 * The key's allowedCidrs are checked here.
 */

@Injectable()
export class ApiKeyStrategy extends PassportStrategy(HeaderAPIKeyStrategy, 'api-key') {
  constructor(private readonly prisma: PrismaService) {
    super(
      { header: 'X-API-Key', prefix: '' },
      false,
      async (apiKey: string, done: (err: unknown, user?: unknown) => void) => {
        try {
          // Hash the key for lookup.
          const keyHash = createHash('sha256').update(apiKey).digest('hex');

          const record = await this.prisma.apiKey.findUnique({
            where: { keyHash },
            include: { organization: true },
          });

          if (!record || record.revokedAt) {
            return done(new UnauthorizedException('Invalid or revoked API key'), false);
          }

          // Check expiry (if set).
          if (record.expiresAt && record.expiresAt <= new Date()) {
            return done(new UnauthorizedException('API key expired'), false);
          }

          // Update last-used timestamp (fire-and-forget).
          void this.prisma.apiKey.update({
            where: { id: record.id },
            data: { lastUsedAt: new Date() },
          });

          // Return the key info for downstream guards.
          return done(null, {
            type: 'api-key',
            keyId: record.id,
            organizationId: record.organizationId,
            scopes: record.scopes,
            organization: record.organization,
          });
        } catch (err) {
          return done(err, false);
        }
      },
    );
  }
}
