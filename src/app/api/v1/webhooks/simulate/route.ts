import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/webhooks/simulate
 * Per §8.11: "Webhook Event Simulator — test endpoint delivery without
 * triggering real events."
 *
 * Accepts: { endpointId, event, payload? }
 * Sends a real HTTP POST with HMAC-SHA256 signature to the configured endpoint.
 * Records the response (status, time, success/failure) for the simulator log.
 */

const EVENT_TEMPLATES: Record<string, () => Record<string, unknown>> = {
  'license.created': () => ({ licenseId: 'lic_demo_' + Date.now(), key: 'AEGIS-XXXX-XXXX-XXXX-XXXX', status: 'ACTIVE', productId: 'prd_atlas', customerId: 'cus_001', issuedAt: new Date().toISOString() }),
  'license.updated': () => ({ licenseId: 'lic_001', oldStatus: 'ACTIVE', newStatus: 'SUSPENDED', reason: 'payment_failed' }),
  'license.revoked': () => ({ licenseId: 'lic_013', reason: 'chargeback_fraud', revokedAt: new Date().toISOString() }),
  'machine.activated': () => ({ machineId: 'mch_demo', licenseId: 'lic_001', fingerprint: 'sha256:abc...', country: 'Singapore', os: 'macOS 15.2' }),
  'machine.deactivated': () => ({ machineId: 'mch_003', licenseId: 'lic_001', reason: 'user_request' }),
  'wallet.credited': () => ({ customerId: 'cus_001', amountCents: 50000, currency: 'USD', provider: 'STRIPE', providerRef: 'ch_stripe_demo' }),
  'wallet.refunded': () => ({ customerId: 'cus_001', amountCents: -5000, currency: 'USD', reason: 'duplicate_charge', approvedBy: 'usr_admin_002' }),
  'tamper.signal': () => ({ machineId: 'mch_015', signalType: 'signature_failure', riskScore: 95, metadata: { expected_key: 'aegis_pk_v1' } }),
};

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'webhooks:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const body = await request.json().catch(() => null);
  if (!body) return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });

  const { endpointId, event, payload } = body as { endpointId: string; event: string; payload?: Record<string, unknown> };
  if (!endpointId || !event) return apiError('VALIDATION_ERROR', 'Missing endpointId or event', { requestId });

  const endpoint = await db.webhookEndpoint.findUnique({ where: { id: endpointId } });
  if (!endpoint || !endpoint.active) return apiError('NOT_FOUND', 'Endpoint not found or inactive', { requestId });

  // Use the template if no payload provided
  const finalPayload = payload ?? (EVENT_TEMPLATES[event]?.() ?? { event, timestamp: new Date().toISOString() });
  const payloadStr = JSON.stringify(finalPayload);

  // Sign with HMAC-SHA256 (same as production delivery)
  const { createHmac } = await import('node:crypto');
  const signature = createHmac('sha256', endpoint.signingSecret).update(payloadStr).digest('hex');

  const start = Date.now();
  let responseStatus: number | null = null;
  let success = false;
  let errorMessage: string | null = null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    const res = await fetch(endpoint.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-aegis-signature': `v1=${signature}`,
        'x-aegis-event': event,
        'x-aegis-delivery': 'simulated',
      },
      body: payloadStr,
      signal: controller.signal,
    });
    clearTimeout(timeout);
    responseStatus = res.status;
    success = res.status >= 200 && res.status < 300;
    if (!success) errorMessage = `HTTP ${res.status}`;
  } catch (e) {
    errorMessage = (e as Error).name === 'AbortError' ? 'Timeout (10s)' : (e as Error).message;
  }

  const responseTimeMs = Date.now() - start;

  // Log the simulation
  const sim = await db.webhookSimulation.create({
    data: {
      endpointId,
      event,
      payload: payloadStr,
      responseStatus,
      responseTimeMs,
      success,
      errorMessage,
      simulatedBy: 'usr_owner_001',
    },
  });

  return apiSuccess({
    simulation: sim,
    request: {
      url: endpoint.url,
      method: 'POST',
      headers: { 'x-aegis-signature': `v1=${signature.slice(0, 16)}...`, 'x-aegis-event': event },
      body: finalPayload,
    },
  }, { requestId });
}
