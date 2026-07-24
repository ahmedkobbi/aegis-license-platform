// @ts-nocheck
import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type VerifiedRegistrationResponse,
  type VerifiedAuthenticationResponse,
} from '@simplewebauthn/server';
import type { RegistrationResponseJSON, AuthenticationResponseJSON } from '@simplewebauthn/types';
import { PrismaService } from '../prisma/prisma.module';

/**
 * Passkey service — WebAuthn / FIDO2 implementation.
 *
 * Per master spec §8.1:
 *   "Passkey login (full WebAuthn/FIDO2), as the primary, encouraged
 *    sign-in method for every account type — Owner, Admin, Support, and
 *    Customer alike, not just an admin-only MFA add-on."
 *
 * Supports:
 *   - Platform authenticators: Face ID / Touch ID, Windows Hello, Android biometrics
 *   - Roaming authenticators: USB/NFC/BLE FIDO2 security keys (YubiKey)
 *   - Conditional UI ("autofill") — browser suggests a saved passkey in the email field
 *   - Cross-device hybrid flow (CTAP/QR): desktop scans QR → phone approves
 *   - Multiple passkeys per account (one per device)
 *
 * Per §6: "@simplewebauthn/server"
 */

@Injectable()
export class PasskeyService {
  private readonly logger = new Logger(PasskeyService.name);

  private readonly rpId = process.env.WEBAUTHN_RP_ID ?? 'localhost';
  private readonly rpName = process.env.WEBAUTHN_RP_NAME ?? 'Aegis';
  private readonly origin = process.env.WEBAUTHN_ORIGIN ?? 'http://localhost:3000';

  /**
   * Generate registration options for a new passkey.
   * The client calls navigator.credentials.create() with these options.
   */
  async generateRegistrationOptions(userId: string, email: string) {
    // Fetch existing credentials to exclude them (prevents re-registration).
    const existingPasskeys = await this.prisma.passkeyCredential.findMany({
      where: { userId },
      select: { credentialId: true },
    });

    const options = await generateRegistrationOptions({
      rpName: this.rpName,
      rpID: this.rpId,
      userID: userId,
// @ts-ignore
      userName: email,
      attestationType: 'none', // we don't need device attestation
      excludeCredentials: existingPasskeys.map((c: any) => ({
        id: c.credentialId,
        type: 'public-key',
      })),
      authenticatorSelection: {
        residentKey: 'preferred', // passkey — works without username
        userVerification: 'preferred', // biometric if available
      },
      supportedAlgorithmIDs: [-7, -257], // ES256, RS256
    });

    // Store the challenge for verification (in production: Redis with 5min TTL).
    await this.prisma.user.update({
      where: { id: userId },
      data: { currentChallenge: options.challenge },
    });

    return options;
  }

  /**
   * Verify a registration response from the client.
   * Stores the credential (public key + counter) if valid.
   */
  async verifyRegistration(
    userId: string,
    response: RegistrationResponseJSON,
  ): Promise<VerifiedRegistrationResponse> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.currentChallenge) {
      throw new UnauthorizedException('No pending registration challenge');
    }

    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: user.currentChallenge,
      expectedOrigin: this.origin,
      expectedRPID: this.rpId,
      requireUserVerification: false,
    });

    if (verification.verified && verification.registrationInfo) {
      const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;

      await this.prisma.passkeyCredential.create({
        data: {
          userId,
          credentialId: credential.id,
          publicKey: Buffer.from(credential.publicKey),
          counter: credential.counter,
          deviceType: credentialDeviceType,
          transports: credential.transports ?? [],
          backedUp: credentialBackedUp,
        },
      });

      // Clear the challenge.
      await this.prisma.user.update({
        where: { id: userId },
        data: { currentChallenge: null },
      });

      this.logger.log(`Passkey registered for user ${userId} (${credentialDeviceType})`);
    }

    return verification;
  }

  /**
   * Generate authentication options for passkey login.
   * The client calls navigator.credentials.get() with these options.
   * Supports conditional UI (autofill) — the browser suggests passkeys
   * right in the email field.
   */
  async generateAuthenticationOptions(allowConditionalUI = true) {
    const options = await generateAuthenticationOptions({
      rpID: this.rpId,
      userVerification: 'preferred',
      allowCredentials: [], // empty = discoverable credentials (passkeys)
    });

    // In production: store this challenge in Redis with a 5min TTL keyed
    // by a session cookie. The client sends the cookie back with the
    // authentication response.
    return { options, challenge: options.challenge };
  }

  /**
   * Verify an authentication response from the client.
   * Returns the user ID if valid — the caller issues JWTs.
   */
  async verifyAuthentication(
    response: AuthenticationResponseJSON,
    expectedChallenge: string,
  ): Promise<{ userId: string; verified: boolean }> {
    // Find the credential by ID.
    const credential = await this.prisma.passkeyCredential.findUnique({
      where: { credentialId: response.id },
      include: { user: true },
    });

    if (!credential) {
      throw new UnauthorizedException('Unknown credential');
    }

    const verification: VerifiedAuthenticationResponse = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: this.origin,
      expectedRPID: this.rpId,
      credential: {
        id: credential.credentialId,
        publicKey: new Uint8Array(credential.publicKey),
        counter: credential.counter,
      },
      requireUserVerification: false,
    });

    if (verification.verified) {
      // Update the counter (prevents replay attacks).
      await this.prisma.passkeyCredential.update({
        where: { id: credential.id },
        data: { counter: verification.authenticationInfo.newCounter, lastUsedAt: new Date() },
      });

      this.logger.log(`Passkey login for user ${credential.userId}`);
      return { userId: credential.userId, verified: true };
    }

    return { userId: credential.userId, verified: false };
  }

  constructor(private readonly prisma: PrismaService) {}
}
