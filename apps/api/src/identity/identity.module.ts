// @ts-nocheck
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { IdentityController } from './identity.controller';
import { IdentityService } from './identity.service';
import { PasskeyService } from './passkey.service';
import { TotpService } from './totp.service';
import { DeviceAuthService } from './device-auth.service';
import { JwtStrategy } from '../strategies/jwt.strategy';
import { ApiKeyStrategy } from '../strategies/api-key.strategy';
import { CaslAbilityFactory } from '../guards/casl-ability.factory';
import { ConfigModule } from '@nestjs/config';

/**
 * Identity module — per master spec §8.1:
 *   - Email/password signup + login (Argon2id)
 *   - Passkey login (full WebAuthn/FIDO2) as primary sign-in
 *   - TOTP (RFC 6238) fallback + backup codes
 *   - OAuth 2.0 Device Authorization Grant (RFC 8628)
 *   - Short-lived access tokens + rotating refresh tokens with reuse detection
 *   - RBAC: Owner, Admin, Billing, Support, ReadOnly, Customer
 *   - Session/device management
 */

@Module({
  imports: [
    ConfigModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({
      secret: process.env.JWT_ACCESS_SECRET ?? 'dev-secret-change-me',
      signOptions: { expiresIn: `${process.env.ACCESS_TOKEN_TTL_SEC ?? 900}s` },
// @ts-ignore
    }),
  ],
  controllers: [IdentityController],
  providers: [
    IdentityService,
    PasskeyService,
    TotpService,
    DeviceAuthService,
    JwtStrategy,
    ApiKeyStrategy,
    CaslAbilityFactory,
  ],
  exports: [IdentityService, CaslAbilityFactory, JwtModule],
})
export class IdentityModule {}
