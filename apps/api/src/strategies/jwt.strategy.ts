import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.module.js';

/**
 * JWT strategy — validates Bearer tokens on every protected route.
 *
 * Per master spec §10:
 *   "Access tokens short-lived (~15 min)."
 *
 * The JWT payload: { sub, email, role, type }
 * The user is attached to req.user for downstream guards + handlers.
 */

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  type: 'access' | 'mfa_challenge' | 'email_verification';
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: string;
  type: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_ACCESS_SECRET ?? 'dev-secret-change-me',
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    // Only accept access tokens — not MFA challenges or verification tokens.
    if (payload.type !== 'access') {
      throw new UnauthorizedException('Invalid token type');
    }

    // Verify the user still exists (revoked users' tokens are rejected).
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      type: payload.type,
    };
  }
}
