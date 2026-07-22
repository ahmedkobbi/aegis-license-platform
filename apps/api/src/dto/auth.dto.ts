import { IsEmail, IsString, MinLength, MaxLength, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * Auth DTOs — per master spec §10:
 *   "Every DTO validated (class-validator, whitelist: true,
 *    forbidNonWhitelisted: true)."
 */

export class LoginDto {
  @ApiProperty({ example: 'owner@aegis-demo.io' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'secure-password-123', minLength: 12 })
  @IsString()
  @MinLength(12, { message: 'Password must be at least 12 characters' })
  @MaxLength(128)
  password: string;
}

export class LoginTotpDto {
  @ApiProperty({ description: 'MFA challenge token from the login response' })
  @IsString()
  mfaToken: string;

  @ApiProperty({ example: '123456', description: '6-digit TOTP code' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'TOTP code must be 6 digits' })
  code: string;
}

export class RefreshDto {
  @ApiProperty()
  @IsString()
  refreshToken: string;
}

export class SignupDto {
  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 12 })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password: string;

  @ApiProperty()
  @IsString()
  organizationId: string;
}

export class ActivateLicenseDto {
  @ApiProperty({ example: 'AEGIS-7K2P-9XQR-4M1T-VBWZ' })
  @IsString()
  @Matches(/^AEGIS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/, {
    message: 'Invalid license key format',
  })
  licenseKey: string;

  @ApiProperty({ example: 'sha256:9f2c4e1a...' })
  @IsString()
  @Matches(/^sha256:[0-9a-f]{64}/, { message: 'Fingerprint must be sha256:<64 hex chars>' })
  fingerprint: string;

  @ApiProperty({ example: 'DESKTOP-J4KD91' })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  machineName: string;

  @ApiProperty({ example: 'windows-11' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  os: string;

  @ApiProperty({ example: '3.4.1' })
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  appVersion: string;
}

export class HeartbeatDto {
  @ApiProperty()
  @IsString()
  certificate: string;

  @ApiProperty({ example: 'sha256:9f2c4e1a...' })
  @IsString()
  @Matches(/^sha256:[0-9a-f]{64}/)
  fingerprint: string;
}

export class DeactivateDto {
  @ApiProperty()
  @IsString()
  @Matches(/^sha256:[0-9a-f]{64}/)
  fingerprint: string;
}

export class ValidateDto {
  @ApiProperty({ example: 'AEGIS-7K2P-9XQR-4M1T-VBWZ' })
  @IsString()
  @Matches(/^AEGIS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  licenseKey: string;

  @ApiProperty({ example: 'sha256:9f2c4e1a...' })
  @IsString()
  @Matches(/^sha256:[0-9a-f]{64}/)
  fingerprint: string;
}

export class IssueCommandDto {
  @ApiProperty({ enum: ['LOCK', 'UNLOCK', 'WIPE_LICENSE', 'FORCE_HEARTBEAT'] })
  @IsString()
  type: 'LOCK' | 'UNLOCK' | 'WIPE_LICENSE' | 'FORCE_HEARTBEAT';

  @ApiProperty({ example: 'payment_failed' })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason: string;

  @ApiProperty({ default: false })
  requiresDualControl?: boolean;
}

export class UsageReportDto {
  @ApiProperty({ type: 'array' })
  events: UsageEventDto[];
}

export class UsageEventDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  customerId: string;

  @ApiProperty({ required: false })
  @IsString()
  licenseId?: string;

  @ApiProperty()
  @IsString()
  feature: string;

  @ApiProperty({ minimum: 1 })
  @IsString()
  quantity: number;

  @ApiProperty({ required: false })
  metadata?: Record<string, unknown>;

  @ApiProperty()
  @IsString()
  timestamp: string;
}
