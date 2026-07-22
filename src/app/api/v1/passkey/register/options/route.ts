import { apiSuccess, generateRequestId } from '@/lib/api-response';

/**
 * POST /api/v1/passkey/register/options
 * Per §8.1: "Passkey login (full WebAuthn/FIDO2) — platform authenticators,
 * roaming authenticators, conditional UI, cross-device hybrid flow."
 * Returns WebAuthn registration options for navigator.credentials.create().
 */
export async function POST(request: Request) {
  const requestId = generateRequestId();
  // In production: use @simplewebauthn/server generateRegistrationOptions()
  return apiSuccess({
    rp: { name: 'Aegis', id: 'localhost' },
    user: { id: 'usr_owner_001', name: 'owner@aegis-demo.io', displayName: 'Avery Chen' },
    challenge: crypto.randomUUID() + crypto.randomUUID(),
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 },  // ES256
      { type: 'public-key', alg: -257 }, // RS256
    ],
    timeout: 60_000,
    attestation: 'none',
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'preferred',
    },
    excludeCredentials: [],
  }, { requestId });
}
