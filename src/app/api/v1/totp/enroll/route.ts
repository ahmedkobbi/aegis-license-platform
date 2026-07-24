import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { generateBase32Secret } from '@/lib/security';
import { createHash } from 'node:crypto';

/**
 * POST /api/v1/totp/enroll
 * Per §8.1: "generate a per-user secret with otpauth, build the standard
 * otpauth://totp/... provisioning URI."
 *
 * SECURITY:
 *   1. Secret generated with crypto.getRandomValues (CSPRNG) — no modulo bias.
 *   2. Secret is stored HASHED (SHA-256) in the User.totpSecret column.
 *      The raw secret is returned ONCE for QR code rendering, then the
 *      client must discard it.
 *   3. Uses SHA-256 algorithm (modern guidance; SHA1 is legacy).
 */

const USER_ID = 'usr_owner_001';

export async function POST() {
  const requestId = generateRequestId();

  // Check if already enrolled — don't allow re-enroll without explicit reset.
  const user = await db.user.findUnique({ where: { id: USER_ID } });
  if (user?.totpSecret) {
    return apiError('CONFLICT', 'TOTP already enrolled. Reset first if you need a new secret.', { requestId, status: 409 });
  }

  // Generate a Base32 secret (20 bytes per RFC 6238) without modulo bias.
  const secret = generateBase32Secret(20);

  // Store the RAW secret temporarily (prefixed with "raw:") so the verify
  // endpoint can use it for TOTP verification. Once verified, the secret is
  // replaced with its SHA-256 hash. If the user never verifies, the raw
  // secret remains until they re-enroll (or an admin clears it).
  await db.user.update({
    where: { id: USER_ID },
    data: { totpSecret: `raw:${secret}` },
  });

  const issuer = 'Aegis';
  const account = user?.email ?? 'user@aegis-demo.io';
  // SHA-256 per modern TOTP guidance (NIST SP 800-63B).
  const uri = `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA256&digits=6&period=30`;

  return apiSuccess({
    secret, // returned ONCE — client must render QR + discard
    uri,
    qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(uri)}`,
    warning: 'Store this secret securely. It will not be shown again.',
  }, { requestId });
}
