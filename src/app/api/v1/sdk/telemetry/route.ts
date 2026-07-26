import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';
import { z } from 'zod';

const Schema = z.object({
  sdkVersion: z.string().min(1),
  language: z.enum(['typescript', 'python', 'go', 'rust', 'java', 'csharp']),
  licenseId: z.string().optional(),
  machineId: z.string().optional(),
  event: z.enum(['activate', 'heartbeat', 'validate', 'deactivate', 'error', 'crash']),
  duration: z.number().int().optional(),
  success: z.boolean().default(true),
  errorMessage: z.string().max(500).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const url = new URL(request.url);
  const hours = parseInt(url.searchParams.get('hours') ?? '24', 10);
  const since = new Date(Date.now() - hours * 3600_000);

  const [events, byLanguage, byEvent, errorRate] = await Promise.all([
    db.sdkTelemetry.findMany({
      where: { organizationId: auth.user!.organizationId, timestamp: { gte: since } },
      orderBy: { timestamp: 'desc' },
      take: 100,
    }),
    db.sdkTelemetry.groupBy({
      by: ['language'],
      where: { organizationId: auth.user!.organizationId, timestamp: { gte: since } },
      _count: true,
    }),
    db.sdkTelemetry.groupBy({
      by: ['event'],
      where: { organizationId: auth.user!.organizationId, timestamp: { gte: since } },
      _count: true,
    }),
    db.sdkTelemetry.aggregate({
      where: { organizationId: auth.user!.organizationId, timestamp: { gte: since } },
      _count: { success: true },
    }),
  ]);

  const totalEvents = events.length;
  const errorCount = events.filter((e) => !e.success).length;

  return apiSuccess({
    events,
    summary: {
      totalEvents,
      errorRate: totalEvents ? (errorCount / totalEvents * 100).toFixed(1) : '0',
      byLanguage: byLanguage.map((g) => ({ language: g.language, count: g._count })),
      byEvent: byEvent.map((g) => ({ event: g.event, count: g._count })),
    },
  }, { requestId });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:sdk-telemetry:${ip}`, { limit: 1000, windowMs: 60_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many telemetry events', { requestId, status: 429 });

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  // Use API key's org or the demo org
  const auth = await requireAuth(request, { allowSession: false });
  const orgId = auth.ok ? auth.user!.organizationId : 'org_aegis_demo';

  const event = await db.sdkTelemetry.create({
    data: {
      organizationId: orgId,
      sdkVersion: parsed.data.sdkVersion,
      language: parsed.data.language,
      licenseId: parsed.data.licenseId ?? null,
      machineId: parsed.data.machineId ?? null,
      event: parsed.data.event,
      duration: parsed.data.duration ?? null,
      success: parsed.data.success,
      errorMessage: parsed.data.errorMessage ?? null,
      metadata: JSON.stringify(parsed.data.metadata ?? {}),
    },
  });

  return apiSuccess({ received: true, id: event.id }, { requestId }, 201);
}
