import { apiSuccess, generateRequestId } from '@/lib/api-response';

/**
 * POST /api/v1/passkey/auth/options
 * Per §8.1: "Conditional UI (autofill): the browser suggests a saved
 * passkey right in the email field."
 * Returns WebAuthn authentication options for navigator.credentials.get().
 */
export async function POST() {
  const requestId = generateRequestId();
  return apiSuccess({
    challenge: crypto.randomUUID() + crypto.randomUUID(),
    rpId: 'localhost',
    timeout: 60_000,
    userVerification: 'preferred',
    allowCredentials: [], // empty = discoverable credentials (passkeys)
  }, { requestId });
}
