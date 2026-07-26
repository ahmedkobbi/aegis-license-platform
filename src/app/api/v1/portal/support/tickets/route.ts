import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';
import { z } from 'zod';

/**
 * POST /api/v1/portal/support/tickets
 *
 * Customer self-service support ticket submission. The customer can
 * create a new support ticket from the portal. The ticket is scoped to
 * their customerId (read from the session, never from the body).
 *
 * SECURITY:
 *   - Auth required with role: CUSTOMER
 *   - customerId comes from the session — body cannot override it
 *   - Rate-limited to 5 tickets / hour per customer (prevents spam)
 *   - Audit log records the ticket creation
 *   - Subject + body length-limited (DoS guard)
 *
 * SIDE EFFECTS:
 *   - New SupportTicket row created with status OPEN, priority NORMAL
 *   - Audit log entry created (action: portal.ticket.create)
 *   - (In production) email notification sent to support team
 */

const TicketSchema = z.object({
  subject: z.string().min(5, 'Subject must be at least 5 characters').max(200),
  body: z.string().min(10, 'Description must be at least 10 characters').max(10_000),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional().default('NORMAL'),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request, { role: ['CUSTOMER'] });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const customerId = auth.user!.customerId;

  if (!customerId) {
    return apiError('FORBIDDEN', 'Customer account not linked', { requestId, status: 403 });
  }

  // Rate limit: 5 tickets / hour per customer.
  const rl = checkRateLimit(`rl:portal-ticket:${customerId}`, {
    limit: 5,
    windowMs: 60 * 60_000,
  });
  if (!rl.allowed) {
    return apiError('RATE_LIMITED', 'Too many tickets — try again later', {
      requestId,
      status: 429,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = TicketSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(
      parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
      requestId,
    );
  }

  // Load the customer to get their name + org.
  const customer = await db.customer.findUnique({
    where: { id: customerId },
    select: { id: true, name: true, email: true, organizationId: true, locale: true },
  });
  if (!customer) {
    return apiError('NOT_FOUND', 'Customer record not found', { requestId });
  }

  // Create the ticket. The initial message is stored as a JSON array in
  // the `messages` column (the schema uses a string field for this).
  const initialMessages = JSON.stringify([
    {
      from: 'customer',
      body: parsed.data.body,
      at: new Date().toISOString(),
    },
  ]);

  const ticket = await db.supportTicket.create({
    data: {
      customerId,
      customerName: customer.name ?? customer.email,
      subject: parsed.data.subject,
      status: 'OPEN',
      priority: parsed.data.priority,
      messages: initialMessages,
    },
    select: {
      id: true,
      subject: true,
      status: true,
      priority: true,
      createdAt: true,
    },
  });

  // Audit log the ticket creation.
  await db.auditLog.create({
    data: {
      organizationId: customer.organizationId,
      actorId: auth.user!.id,
      actorName: auth.user!.email,
      action: 'portal.ticket.create',
      targetType: 'SupportTicket',
      targetId: ticket.id,
      targetLabel: ticket.subject.slice(0, 60),
      ip,
      metadata: JSON.stringify({
        selfService: true,
        customerId,
        priority: parsed.data.priority,
      }),
    },
  });

  return apiSuccess(
    {
      ticket: {
        ...ticket,
        createdAt: ticket.createdAt.toISOString(),
      },
      message: 'Ticket submitted. Our support team will respond within 24 hours.',
    },
    { requestId },
    201,
  );
}
