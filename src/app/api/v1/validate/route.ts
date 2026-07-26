import { z } from 'zod';
import { apiSuccess, apiError, apiValidationError, rateLimitResponse, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';

/**
 * POST /api/v1/validate
 *
 * Per master spec §10 + §11: "Rate limiting — sane-but-capped limits on
 * /validate and /heartbeat" + "p95 < 150ms on /validate and /heartbeat
 * under load (these are your hottest paths)."
 *
 * Lightweight validation endpoint the SDK calls on every app launch.
 * Checks whether a license is still valid WITHOUT issuing a new certificate.
 */

const ValidateSchema = z.object({
  licenseKey: z.string().regex(/^AEGIS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/),
  fingerprint: z.string().regex(/^sha256:[0-9a-f]{64}/),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);

  // 200 req/min per IP (per §10: "sane-but-capped limits on /validate").
  const rlConfig = { limit: 200, windowMs: 60_000 };
  const rl = await checkRateLimit(`rl:validate:${ip}`, rlConfig);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfter ?? 60, requestId);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = ValidateSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      requestId,
    );
  }

  const license = await db.license.findUnique({
    where: { key: parsed.data.licenseKey },
    select: { id: true, status: true, expiresAt: true },
  });

  if (!license) {
    return apiError('NOT_FOUND', 'License not found', { requestId });
  }

  // Check license state — return minimal info for sub-50ms response.
  const VALID_STATES = ['ACTIVE', 'TRIAL'];
  if (!VALID_STATES.includes(license.status)) {
    return apiSuccess(
      {
        valid: false,
        status: license.status,
        reason: `License is ${license.status}`,
        requestId,
      },
      { requestId },
    );
  }

  // Check expiry.
  if (license.expiresAt && license.expiresAt < new Date()) {
    return apiSuccess(
      {
        valid: false,
        status: 'EXPIRED',
        reason: 'License has expired',
        requestId,
      },
      { requestId },
    );
  }

  // Valid — return minimal confirmation.
  return apiSuccess(
    {
      valid: true,
      status: license.status,
      expiresAt: license.expiresAt?.toISOString() ?? null,
      requestId,
    },
    { requestId },
  );
}
