import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { signLicenseCertificate } from '@/lib/signing';

/**
 * GET /api/v1/sdk/version
 * Per §9.3: SDK Auto-Updater with Signature Verification.
 *
 * Returns the latest SDK version + a signed update manifest.
 * The SDK calls this on startup. If a newer version exists, it downloads
 * the update, verifies its SHA-256 hash + Ed25519 signature, then swaps.
 */
export async function GET() {
  const requestId = generateRequestId();

  const manifest = {
    latestVersion: '1.2.0',
    minimumVersion: '1.0.0', // versions below this are force-update required
    releaseDate: '2026-07-20T00:00:00Z',
    downloadUrl: 'https://cdn.aegis-demo.io/sdk/aegis-license-sdk-1.2.0.tgz',
    sha256: 'a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456',
    changelog: [
      'Security: patched Ed25519 key extraction vulnerability (CVE-2026-XXXX)',
      'Feature: added offline grace window escalation states',
      'Fix: heartbeat backoff now respects maxRetries',
    ],
    forceUpdate: false, // true = old versions stop working after 7 days
    forceUpdateDeadline: null as string | null,
  };

  // Sign the manifest so the SDK can verify it wasn't tampered with.
  const signature = signLicenseCertificate({
    iss: 'https://api.aegis-demo.io',
    sub: 'sdk-update-manifest',
    cust: 'all',
    fp: 'sha256:' + manifest.sha256,
    ent: { features: [manifest.latestVersion] },
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
    nonce: crypto.randomUUID(),
  });

  return apiSuccess({
    ...manifest,
    signature,
    signingAlgorithm: 'EdDSA',
  }, { requestId });
}
