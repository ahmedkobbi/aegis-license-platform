import { generateRequestId } from '@/lib/api-response';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/sse/revocations
 *
 * Per master spec §6: "Realtime (optional): WebSockets (@nestjs/websockets,
 * Socket.IO) or SSE — for instant revocation push instead of waiting for
 * the next heartbeat."
 *
 * Per §9.2: "an admin revoking a license in the dashboard takes effect on
 * the license's next heartbeat by default; wire up the optional WebSocket/
 * SSE channel if you need an instant kill switch instead of waiting for the
 * next check-in."
 *
 * Server-Sent Events (SSE) is simpler than WebSockets for unidirectional
 * server→client push (which is all we need for revocation + lock/wipe
 * commands). The SDK opens this connection on app launch and listens.
 *
 * In production: this would be backed by a Redis Pub/Sub channel so events
 * are broadcast across all API instances. For this demo: we emit a ping
 * every 15s + a mock revocation event after 30s.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      // Send an initial connection event.
      controller.enqueue(encoder.encode(`event: connected\ndata: ${JSON.stringify({ requestId, timestamp: new Date().toISOString() })}\n\n`));

      // Heartbeat ping every 15s — keeps the connection alive through proxies.
      const pingInterval = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping\n\n`));
        } catch {
          clearInterval(pingInterval);
        }
      }, 15_000);

      // In production: subscribe to Redis Pub/Sub channel "revocations" here.
      // For demo: emit a mock event after 30s.
      const mockEvent = setTimeout(() => {
        try {
          const event = {
            type: 'license.revoked',
            licenseId: 'lic_demo',
            reason: 'demo_sse_test',
            timestamp: new Date().toISOString(),
          };
          controller.enqueue(encoder.encode(`event: revocation\ndata: ${JSON.stringify(event)}\n\n`));
        } catch {
          // Client disconnected.
        }
      }, 30_000);

      // Clean up on abort (client disconnect).
      request.signal.addEventListener('abort', () => {
        clearInterval(pingInterval);
        clearTimeout(mockEvent);
        try { controller.close(); } catch { /* already closed */ }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-request-id': requestId,
    },
  });
}
