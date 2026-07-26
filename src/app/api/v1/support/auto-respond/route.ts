import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { generateAutoResponse } from '@/lib/enterprise-features';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/support/auto-respond
 * #12: AI Support Auto-Responder — classifies + auto-responds to tickets.
 */
export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'support:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const body = await request.json().catch(() => ({}));
  const ticketId = (body as { ticketId?: string }).ticketId;

  // Find the ticket (or pick the first OPEN one).
  const ticket = ticketId
    ? await db.supportTicket.findUnique({ where: { id: ticketId } })
    : await db.supportTicket.findFirst({ where: { status: 'OPEN' }, orderBy: { createdAt: 'asc' } });

  if (!ticket) {
    return apiError('NOT_FOUND', 'No ticket found', { requestId });
  }

  // Re-hydrate the messages JSON + shape for the generator (only requires id/subject/messages).
  const messages = ticket.messages ? JSON.parse(ticket.messages) : [];
  const result = generateAutoResponse({
    id: ticket.id,
    subject: ticket.subject,
    messages,
  });

  // If the auto-responder produced a reply, persist it on the ticket.
  if (result.autoResponse) {
    const newMessage = { from: 'agent', body: result.autoResponse, at: new Date().toISOString() };
    messages.push(newMessage);
    await db.supportTicket.update({
      where: { id: ticket.id },
      data: {
        messages: JSON.stringify(messages),
        updatedAt: new Date(),
      },
    });
  }

  return apiSuccess(result, { requestId });
}
