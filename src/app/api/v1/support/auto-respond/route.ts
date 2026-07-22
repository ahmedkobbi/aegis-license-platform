import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { generateAutoResponse } from '@/lib/enterprise-features';
import { supportTickets } from '@/lib/mock-data';

/**
 * POST /api/v1/support/auto-respond
 * #12: AI Support Auto-Responder — classifies + auto-responds to tickets.
 */
export async function POST(request: Request) {
  const requestId = generateRequestId();
  const body = await request.json().catch(() => ({}));
  const ticketId = (body as { ticketId?: string }).ticketId;

  // Find the ticket or use the first open one
  const ticket = ticketId
    ? supportTickets.find((t) => t.id === ticketId)
    : supportTickets.find((t) => t.status === 'OPEN');

  if (!ticket) {
    return apiSuccess({ error: 'No ticket found' }, { requestId, status: 404 });
  }

  const result = generateAutoResponse(ticket);
  return apiSuccess(result, { requestId });
}
