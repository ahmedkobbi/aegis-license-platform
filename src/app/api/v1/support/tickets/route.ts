import { apiSuccess, apiError, apiValidationError, generateRequestId, getIdempotentResponse, storeIdempotentResponse } from '@/lib/api-response';
import { supportTickets } from '@/lib/mock-data';
import { z } from 'zod';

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
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const status = url.searchParams.get('status');
  const filtered = status ? supportTickets.filter((t) => t.status === status.toUpperCase()) : supportTickets;
  return apiSuccess({ tickets: filtered }, { requestId, meta: { total: filtered.length } });
}

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const idempKey = request.headers.get('idempotency-key');
  if (idempKey) {
    const cached = getIdempotentResponse(`ticket:${idempKey}`);
    if (cached) return apiSuccess(cached, { requestId });
  }

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const ticket = {
    id: `tkt_${crypto.randomUUID().slice(0, 8)}`,
    subject: parsed.data.subject,
    customerId: parsed.data.customerId,
    customer: 'New Customer',
    status: 'OPEN' as const,
    priority: parsed.data.priority,
    updatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    messages: [{ from: 'customer' as const, body: parsed.data.body, at: new Date().toISOString() }],
  };
  supportTickets.push(ticket as never);

  if (idempKey) storeIdempotentResponse(`ticket:${idempKey}`, ticket);
  return apiSuccess(ticket, { requestId }, 201);
}
