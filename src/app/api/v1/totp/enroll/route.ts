import { apiSuccess, generateRequestId } from '@/lib/api-response';

/**
 * POST /api/v1/totp/enroll
 * Per §8.1: "generate a per-user secret with otpauth, build the standard
 * otpauth://totp/... provisioning URI."
 * Returns the secret + provisioning URI for QR code rendering.
 */
export async function POST() {
  const requestId = generateRequestId();
  // Generate a Base32 secret (20 bytes per RFC 6238).
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  let secret = '';
  for (let i = 0; i < bytes.length; i++) secret += chars[bytes[i]! % 32];

  const issuer = 'Aegis';
  const account = 'owner@aegis-demo.io';
  const uri = `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;

  return apiSuccess({ secret, uri, qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(uri)}` }, { requestId });
}
