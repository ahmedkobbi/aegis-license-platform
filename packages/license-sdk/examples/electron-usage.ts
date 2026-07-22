/**
 * Example: Aegis SDK + Electron — the full lifecycle.
 *
 * Run with: `bun packages/license-sdk/examples/electron-usage.ts`
 *
 * This is a documentation example — it does NOT connect to a real server.
 * It demonstrates the API surface and the order of operations.
 */

import {
  AegisClient,
  MemoryStorage,
  signCertificate,
  generateKeyPair,
  type LicenseCertificatePayload,
} from '../src/index.js';

async function main() {
  // ── Setup ──────────────────────────────────────────────────────────────
  // In production, the public key is compiled into the SDK at build time
  // and the private key NEVER leaves the Aegis signing service.
  const { publicKey, privateKey } = generateKeyPair();
  const storage = new MemoryStorage();

  // Mock fetch — a real app would use the global fetch.
  const mockFetch = (() => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const impl = async (url: string, init?: RequestInit): Promise<Response> => {
      calls.push({ url, init });
      // Mock /v1/licenses/activate: returns a signed certificate.
      if (url.endsWith('/v1/licenses/activate')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { licenseKey: string; fingerprint: string };
        const now = Math.floor(Date.now() / 1000);
        const payload: LicenseCertificatePayload = {
          iss: 'https://api.aegis-demo.io',
          sub: 'lic_demo_001',
          cust: 'cus_demo_001',
          fp: body.fingerprint,
          ent: { seats: 5, features: ['pro-export', 'priority-sync'] },
          iat: now,
          exp: now + 365 * 86_400,
          nonce: crypto.randomUUID(),
        };
        const certificate = signCertificate(payload, privateKey);
        return new Response(
          JSON.stringify({
            activationId: 'act_demo',
            certificate,
            expiresAt: new Date(payload.exp * 1000).toISOString(),
            entitlements: payload.ent,
            nextHeartbeatBy: new Date(now * 1000 + 24 * 3_600_000).toISOString(),
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      // Mock /oauth/device/code
      if (url.endsWith('/oauth/device/code')) {
        return new Response(
          JSON.stringify({
            device_code: 'dc_demo',
            user_code: 'ABCD-1234',
            verification_uri: 'https://aegis-demo.io/activate',
            expires_in: 600,
            interval: 5,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      // Mock /oauth/device/token
      if (url.endsWith('/oauth/device/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'at_demo',
            refresh_token: 'rt_demo',
            token_type: 'Bearer',
            expires_in: 900,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      // Mock /v1/licenses/heartbeat
      if (url.endsWith('/v1/licenses/heartbeat')) {
        return new Response(
          JSON.stringify({ certificate: null, expiresAt: null, pendingCommand: null }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response('Not Found', { status: 404 });
    };
    return Object.assign(impl, { calls });
  })() as typeof fetch & { calls: { url: string; init?: RequestInit }[] };

  const aegis = new AegisClient({
    apiBaseUrl: 'https://api.aegis-demo.io',
    publicKey,
    storage,
    fetchImpl: mockFetch,
  });

  // ── 1. Authenticate the user (OAuth 2.0 Device Authorization Grant) ────
  console.log('─ Device Authorization Grant ─');
  const handle = await aegis.startDeviceAuth('desktop-app-client-id');
  console.log('  user_code:', handle.response.user_code);
  console.log('  verification_uri:', handle.response.verification_uri);
  // (user goes to the URL in a browser, enters the code, approves)
  const tokens = await aegis.completeDeviceAuth(handle);
  await aegis.storeTokens(tokens);
  console.log('  ✓ tokens stored securely');

  // ── 2. Compute the machine fingerprint (client-side, never leaves) ─────
  console.log('─ Hardware fingerprint ─');
  const fingerprint = aegis.computeFingerprint({
    machineGuid: '550e8400-e29b-41d4-a716-446655440000',
    diskSerial: 'WD-WMC1S1234567',
    primaryNicMac: 'aa:bb:cc:dd:ee:ff',
  });
  console.log('  fingerprint:', fingerprint);

  // ── 3. Activate the license (SDK verifies the returned cert locally) ──
  console.log('─ License activation ─');
  const activation = await aegis.activate(
    'AEGIS-7K2P-9XQR-4M1T-VBWZ',
    fingerprint,
    { machineName: 'DESKTOP-DEMO', os: 'macOS 15.2', appVersion: '3.4.1' },
  );
  console.log('  activationId:', activation.activationId);
  console.log('  expiresAt:', activation.expiresAt);
  console.log('  entitlements:', JSON.stringify(activation.payload.ent));
  console.log('  ✓ certificate signature verified locally');

  // ── 4. Heartbeat ───────────────────────────────────────────────────────
  console.log('─ Heartbeat ─');
  const heartbeat = await aegis.heartbeat();
  console.log('  pendingCommand:', heartbeat.pendingCommand);
  console.log('  ✓ heartbeat succeeded');

  // ── 5. Start the heartbeat scheduler ───────────────────────────────────
  console.log('─ Background heartbeat scheduler ─');
  const scheduler = aegis.startHeartbeat({
    heartbeatIntervalMs: 24 * 3_600_000, // 24h (from policy)
    gracePeriodMs: 7 * 24 * 3_600_000,   // 7d (from policy)
    onStateChange: (s) => console.log('  state:', s.graceState),
    onCommand: async (cmd) => {
      console.log('  received remote command:', cmd);
      // (host app handles LOCK / WIPE_LICENSE via handleRemoteCommand)
    },
  });
  // In a real app, this runs until the app quits.
  setTimeout(() => scheduler.stop(), 100);

  console.log('─ All calls made ─');
  for (const c of mockFetch.calls) {
    console.log(' ', c.url);
  }
}

main().catch(console.error);
