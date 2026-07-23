import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { requireAuth } from '@/lib/session';
import { generateRegistrationOptions } from '@/lib/webauthn';

/**
 * POST /api/v1/passkey/register/options
 * Per §8.1: "Passkey login (full WebAuthn/FIDO2) — platform authenticators,
 * roaming authenticators, conditional UI, cross-device hybrid flow."
 *
 * Returns WebAuthn registration options for navigator.credentials.create().
 * The challenge is cryptographically random + stored in the user's
 * currentChallenge field with a 5-minute expiry.
 *
 * SECURITY:
 *   - Challenge is 32 bytes of CSPRNG output (base64url-encoded)
 *   - Existing credentials are excluded (prevents re-registration)
 *   - User must be authenticated to register a new passkey
 *   - Attestation format 'none' (privacy-preserving — no attestation chain)
 *   - Resident keys preferred (discoverable credentials = passkeys)
 */

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  // Load the user to get email + name
  const { db } = await import('@/lib/db');
  const user = await db.user.findUnique({
    where: { id: auth.user!.id },
    select: { id: true, email: true, totpSecret: true },
  });
  if (!user) return apiError('NOT_FOUND', 'User not found', { requestId });

  const options = await generateRegistrationOptions(
    user.id,
    user.email,
    user.email.split('@')[0], // displayName
  );

  return apiSuccess(options, { requestId });
}
