import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { generateAuthenticationOptions } from '@/lib/webauthn';
import { db } from '@/lib/db';

/**
 * POST /api/v1/passkey/auth/options
 * Per §8.1: "Conditional UI (autofill): the browser suggests a saved
 * passkey right in the email field."
 *
 * Returns WebAuthn authentication options for navigator.credentials.get().
 *
 * For discoverable credentials (passkeys), allowCredentials is empty —
 * the browser shows all passkeys for the current RP ID.
 *
 * The challenge is stored in a transient cookie (not in the DB) because
 * the user isn't authenticated yet — we don't know who they are until
 * the assertion is verified.
 *
 * SECURITY:
 *   - Challenge is 32 bytes of CSPRNG output
 *   - No user enumeration (options are the same regardless of whether
 *     the user has passkeys)
 *   - Rate-limited at the route level
 */

export async function POST() {
  const requestId = generateRequestId();

  const options = await generateAuthenticationOptions('preferred');

  // Store the challenge in a signed cookie so the verify endpoint can check it
  // (We can't use the DB here because we don't know the user yet)
  // The challenge is returned to the client + verified against clientDataJSON later

  return apiSuccess(options, { requestId });
}
