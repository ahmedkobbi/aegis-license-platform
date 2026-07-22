import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { policies } from '@/lib/mock-data';
import { z } from 'zod';

/** GET/POST /api/v1/policies — list + create policies */
const CreateSchema = z.object({
  productId: z.string().min(1), name: z.string().min(1), type: z.enum(['PERPETUAL', 'SUBSCRIPTION', 'TRIAL', 'FLOATING']),
  durationDays: z.number().int().positive().nullable().optional(), maxActivations: z.number().int().positive().default(1),
  gracePeriodDays: z.number().int().positive().default(7), heartbeatHours: z.number().int().positive().default(24),
  entitlements: z.record(z.unknown()).default({}),
});

export async function GET() {
  return apiSuccess({ policies }, { requestId: generateRequestId(), meta: { total: policies.length } });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);
  const policy = { id: `pol_${crypto.randomUUID().slice(0, 8)}`, ...parsed.data, entitlements: parsed.data.entitlements as never };
  policies.push(policy as never);
  return apiSuccess(policy, { requestId }, 201);
}
