// @ts-nocheck
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { HeaderAPIKeyStrategy } from 'passport-headerapikey';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.module';

/**
 * API key strategy — validates X-API-Key header for server-to-server calls.
 * Per master spec §8.7: "API-key auth (scoped, rotatable, rate-limited)."
 */

@Injectable()
export class ApiKeyStrategy extends PassportStrategy(HeaderAPIKeyStrategy, 'api-key') {
  constructor(private prisma: PrismaService) {
    super({ header: 'X-API-Key', prefix: '' }, false, async (apiKey: string, done: any) => {
      const keyHash = createHash('sha256').update(apiKey).digest('hex');
      const record = await prisma.apiKey.findUnique({
        where: { keyHash },
        select: { id: true, scopes: true, organizationId: true, revoked: true },
      });

      if (!record || record.revoked) {
        return done(new UnauthorizedException('Invalid or revoked API key'), false);
      }

      // Update lastUsedAt (fire-and-forget)
      prisma.apiKey.update({ where: { id: record.id }, data: { lastUsedAt: new Date() } }).catch(() => {});

      return done(null, {
        keyId: record.id,
        scopes: record.scopes.split(',').filter(Boolean),
        organizationId: record.organizationId,
      });
    });
  }
}
