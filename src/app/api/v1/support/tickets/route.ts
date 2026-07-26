import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { getIdempotentResponse, storeIdempotentResponse } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/support/tickets — list tickets
 * POST /api/v1/support/tickets — create a ticket
 * Per §8.11: "a lightweight SupportTicket model + inbox in the admin dashboard,
 * and a 'Submit a ticket' / 'Report an issue' entry point in the customer portal."
 */
const CreateSchema = z.object({
  customerId: z.string().min(1),
  subject: z.string().min(1).max(200),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
  body: z.string().min(1).max(5000),
});

export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: 'support:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const status = url.searchParams.get('status');
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '50', 10), 100);
  const offset = (page - 1) * limit;

  const where = status ? { status: status.toUpperCase() } : {};

  const [total, rows] = await Promise.all([
    db.supportTicket.count({ where }),
    db.supportTicket.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { updatedAt: 'desc' },
    }),
  ]);

  const tickets = rows.map((t) => ({
    ...t,
    customer: t.customerName,
    messages: t.messages ? JSON.parse(t.messages) : [],
  }));

  return apiSuccess({ tickets }, { requestId, total, page, pageSize: limit });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'support:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const idempKey = request.headers.get('idempotency-key');
  if (idempKey) {
    const cached = getIdempotentResponse(`ticket:${idempKey}`);
    if (cached) return apiSuccess(cached.body, { requestId });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success)
    return apiValidationError(
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      requestId,
    );

  const customer = await db.customer.findUnique({ where: { id: parsed.data.customerId } });
  if (!customer) return apiError('NOT_FOUND', 'Customer not found', { requestId });

  const now = new Date().toISOString();
  const messages = [{ from: 'customer' as const, body: parsed.data.body, at: now }];

  const ticket = await db.supportTicket.create({
    data: {
      customerId: parsed.data.customerId,
      customerName: customer.name ?? customer.email,
      subject: parsed.data.subject,
      status: 'OPEN',
      priority: parsed.data.priority,
      messages: JSON.stringify(messages),
    },
  });

  const response = {
    ...ticket,
    customer: ticket.customerName,
    messages,
  };

  if (idempKey) storeIdempotentResponse(`ticket:${idempKey}`, 201, response);
  return apiSuccess(response, { requestId }, 201);
}
