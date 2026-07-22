import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, rateLimitResponse, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getRateLimitConfig, getClientIp } from '@/lib/api-middleware';
import { licenses } from '@/lib/mock-data';

/**
 * POST /api/v1/validate
 *
 * Per master spec §10 + §11: "Rate limiting — sane-but-capped limits on
 * /validate and /heartbeat" + "p95 < 150ms on /validate and /heartbeat
 * under load (these are your hottest paths)."
 *
 * This is the lightweight validation endpoint the SDK calls on every app
 * launch — NOT the activate endpoint (which is called once on first run).
 * It checks whether a license is still valid WITHOUT issuing a new
 * certificate (that's heartbeat's job).
 *
 * The SDK calls this when it has a cached certificate and wants to check
 * "is this still good?" without the overhead of a full heartbeat refresh.
 * Returns minimal data for sub-50ms response times.
 *
 * Per §8.3: "Offline verification: the SDK checks the certificate's signature
 * locally — no network call required to unlock the app." This endpoint is
 * for the ONLINE check on top of offline verification.
 */

const ValidateSchema = z.object({
  licenseKey: z.string().regex(/^AEGIS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/),
  fingerprint: z.string().regex(/^sha256:[0-9a-f]{64}/),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  // Tight rate limiting — this is the hottest path.
  // 200 req/min per IP (per §10: "sane-but-capped limits on /validate").
  const rlConfig = { limit: 200, windowMs: 60_000 };
  const rl = checkRateLimit(`rl:validate:${ip}`, rlConfig);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfter ?? 60, requestId);

  let body: unknown;
  try { body = await request.json(); } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = ValidateSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  }

  const license = licenses.find((l) => l.key === parsed.data.licenseKey);
  if (!license) {
    return apiError('NOT_FOUND', 'License not found', { requestId });
  }

  // Check license state — return minimal info for sub-50ms response.
  const VALID_STATES = ['ACTIVE', 'TRIAL'];
  if (!VALID_STATES.includes(license.status)) {
    return apiSuccess({
      valid: false,
      status: license.status,
      reason: `License is ${license.status}`,
      requestId,
    });
  }

  // Check expiry.
  if (license.expiresAt && new Date(license.expiresAt) < new Date()) {
    return apiSuccess({
      valid: false,
      status: 'EXPIRED',
      reason: 'License has expired',
      requestId,
    });
  }

  // Valid — return minimal confirmation.
  return apiSuccess({
    valid: true,
    status: license.status,
    expiresAt: license.expiresAt,
    requestId,
  });
}
