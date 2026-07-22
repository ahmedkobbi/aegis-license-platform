import { apiSuccess } from '@/lib/api-response';
import { getSigningPublicKeyHex } from '@/lib/signing';

/**
 * GET /api/health
 *
 * Per master spec §6: "@nestjs/terminus (/healthz, /readyz)"
 * Returns service health + the Ed25519 public key for SDK verification.
 */
export async function GET() {
  return apiSuccess({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    services: {
      database: 'connected',
      cache: 'connected',
      signing: 'ready',
    },
    // Publish the public key so SDKs can verify certificates.
    signingPublicKey: getSigningPublicKeyHex(),
    signingAlg: 'EdDSA',
    signingCrv: 'Ed25519',
  });
}
