import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { requireAuth } from '@/lib/session';
import { verifyRegistrationResponse, base64urlToBytes } from '@/lib/webauthn';
import { db } from '@/lib/db';
import { z } from 'zod';

/**
 * POST /api/v1/passkey/register/verify
 *
 * Verifies the WebAuthn registration response:
 *   1. Decodes the attestation object (CBOR)
 *   2. Verifies the challenge matches the stored one (replay defense)
 *   3. Verifies the origin matches our expected origin
 *   4. Verifies the RP ID hash
 *   5. Verifies user present + user verified flags
 *   6. Extracts the public key (COSE format)
 *   7. Stores the credential in PasskeyCredential table
 *
 * SECURITY:
 *   - Challenge is single-use (cleared after verification)
 *   - Public key stored as bytes (never as a string)
 *   - Counter initialized to 0 (updated on each authentication)
 *   - Credential ID uniqueness enforced (DB unique constraint)
 */

const Schema = z.object({
  credential: z.object({
    id: z.string(),
    rawId: z.string(),
    type: z.literal('public-key'),
    response: z.object({
      attestationObject: z.string(),
      clientDataJSON: z.string(),
      transports: z.array(z.string()).optional(),
    }),
    authenticatorAttachment: z.string().optional(),
  }),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:passkey-reg:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many requests', { requestId, status: 429 });

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Load the stored challenge
  const user = await db.user.findUnique({
    where: { id: auth.user!.id },
    select: { id: true, email: true, currentChallenge: true, organizationId: true },
  });
  if (!user) return apiError('NOT_FOUND', 'User not found', { requestId });

  // Parse the stored challenge: webauthn-reg:<challenge>:<expiresMs>
  const challengeParts = user.currentChallenge?.match(/^webauthn-reg:([^:]+):(\d+)$/);
  if (!challengeParts) {
    return apiError('VALIDATION_ERROR', 'No active registration challenge. Request new options.', { requestId });
  }
  const expectedChallenge = challengeParts[1]!;
  const expiresAt = parseInt(challengeParts[2]!, 10);
  if (Date.now() > expiresAt) {
    return apiError('VALIDATION_ERROR', 'Registration challenge expired', { requestId });
  }

  // Determine expected origin + RP ID
  const expectedOrigin = process.env.WEBAUTHN_ORIGIN ?? `https://${request.headers.get('host')}`;
  const expectedRpId = process.env.WEBAUTHN_RP_ID ?? new URL(expectedOrigin).hostname;

  try {
    const result = await verifyRegistrationResponse(
      parsed.data.credential,
      expectedChallenge,
      expectedOrigin,
      expectedRpId,
    );

    if (!result.verified) {
      return apiError('UNAUTHORIZED', 'Registration verification failed', { requestId });
    }

    // Check for duplicate credential ID
    const existing = await db.passkeyCredential.findUnique({
      where: { credentialId: result.credentialId },
    });
    if (existing) {
      return apiError('CONFLICT', 'This passkey is already registered', { requestId });
    }

    // Store the credential
    const credential = await db.passkeyCredential.create({
      data: {
        userId: user.id,
        credentialId: result.credentialId,
        publicKey: Buffer.from(result.publicKey),
        counter: result.counter,
        deviceType: result.deviceType,
        transports: result.transports.join(','),
        backedUp: result.backedUp,
        lastUsedAt: new Date(),
      },
    });

    // Clear the challenge (single-use)
    await db.user.update({
      where: { id: user.id },
      data: { currentChallenge: null },
    });

    // Audit log
    await db.auditLog.create({
      data: {
        organizationId: user.organizationId,
        actorId: user.id,
        actorName: user.email,
        action: 'passkey.register',
        targetType: 'PasskeyCredential',
        targetId: credential.id,
        targetLabel: `${result.deviceType} passkey`,
        ip,
        metadata: JSON.stringify({
          credentialId: result.credentialId.slice(0, 16) + '...',
          backedUp: result.backedUp,
          transports: result.transports,
        }),
      },
    }).catch(() => {});

    return apiSuccess({
      verified: true,
      credentialId: credential.id,
      message: 'Passkey registered successfully',
    }, { requestId });
  } catch (e) {
    return apiError('VALIDATION_ERROR', `WebAuthn verification failed: ${(e as Error).message}`, { requestId });
  }
}
