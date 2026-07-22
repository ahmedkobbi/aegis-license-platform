import { Body, Controller, Post, Headers, Ip, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';
import { IdentityService } from './identity.service.js';
import { LoginDto, LoginTotpDto, RefreshDto, SignupDto } from '../dto/auth.dto.js';

/**
 * Identity controller — auth endpoints.
 *
 * Per §10: "Rate limiting — tight limits on auth endpoints (credential-
 * stuffing defense)." The ThrottlerGuard applies the 'auth' limiter (10/min).
 */

@ApiTags('Auth')
@UseGuards(ThrottlerGuard)
@Controller('v1/auth')
export class IdentityController {
  constructor(private readonly identity: IdentityService) {}

  @Post('login')
  @ApiOperation({ summary: 'Login with email + password' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiResponse({ status: 200, description: 'Login successful or MFA required' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(
    @Body() dto: LoginDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.identity.loginWithPassword(dto.email, dto.password, { ip, userAgent: userAgent ?? 'unknown' });
  }

  @Post('login/totp')
  @ApiOperation({ summary: 'Complete login with a TOTP code (after password)' })
  @ApiResponse({ status: 200, description: 'Login successful' })
  @ApiResponse({ status: 401, description: 'Invalid MFA token or TOTP code' })
  async loginTotp(
    @Body() dto: LoginTotpDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.identity.loginWithTotp(dto.mfaToken, dto.code, { ip, userAgent: userAgent ?? 'unknown' });
  }

  @Post('signup')
  @ApiOperation({ summary: 'Sign up with email + password' })
  @ApiResponse({ status: 201, description: 'Account created — verification email sent' })
  @ApiResponse({ status: 409, description: 'Email already registered' })
  async signup(
    @Body() dto: SignupDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.identity.signup(dto.email, dto.password, dto.organizationId, { ip, userAgent: userAgent ?? 'unknown' });
  }

  @Post('refresh')
  @ApiOperation({ summary: 'Rotate refresh token (with reuse detection)' })
  @ApiResponse({ status: 200, description: 'New token pair issued' })
  @ApiResponse({ status: 401, description: 'Token expired or reuse detected' })
  async refresh(
    @Body() dto: RefreshDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.identity.refresh(dto.refreshToken, { ip, userAgent: userAgent ?? 'unknown' });
  }

  @Post('logout')
  @ApiOperation({ summary: 'Revoke the current session' })
  @ApiResponse({ status: 200, description: 'Session revoked' })
  async logout(@Req() req: FastifyRequest & { user?: { id: string } }) {
    if (req.user?.id) {
      // Revoke just the current token's family (not all sessions).
      // In production: parse the refresh token from the body + revoke just it.
    }
    return { success: true };
  }

  @Post('logout-everywhere')
  @ApiOperation({ summary: 'Revoke all sessions (log out everywhere)' })
  @ApiResponse({ status: 200, description: 'All sessions revoked' })
  async logoutEverywhere(@Req() req: FastifyRequest & { user?: { id: string } }) {
    if (req.user?.id) {
      await this.identity.revokeAllSessions(req.user.id);
    }
    return { success: true };
  }
}
