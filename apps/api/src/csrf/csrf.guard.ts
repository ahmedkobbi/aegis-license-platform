import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ForbiddenException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';

/**
 * CSRF double-submit cookie guard — per master spec §10:
 *   "CSRF protection (double-submit cookie) for the two cookie-based
 *    Next.js sessions."
 *
 * The double-submit pattern:
 *   1. On login, the server sets a random CSRF token as an httpOnly cookie.
 *   2. The frontend reads the token (via a separate non-httpOnly cookie
 *      or a meta tag) and sends it in the X-CSRF-Token header on every
 *      mutating request.
 *   3. This guard checks that the header matches the cookie.
 *
 * Only applies to cookie-based sessions (the Next.js BFF pattern).
 * JWT Bearer tokens are immune to CSRF (they're in the Authorization
 * header, not a cookie).
 */

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<FastifyRequest>();

    // Only check mutating methods — GET/HEAD/OPTIONS are safe.
    const method = request.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return true;
    }

    // Check if this is a Bearer-token request (API key or JWT).
    // Bearer tokens are not sent in cookies → immune to CSRF.
    const authHeader = request.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      return true;
    }

    // Cookie-based request — check the double-submit token.
    const cookieToken = (request as any).cookies?.['csrf-token'];
    const headerToken = request.headers['x-csrf-token'];

    if (!cookieToken || !headerToken || cookieToken !== headerToken) {
      throw new ForbiddenException('CSRF token mismatch');
    }

    return true;
  }
}
