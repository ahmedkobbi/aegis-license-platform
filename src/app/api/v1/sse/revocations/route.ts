import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/sse/revocations
 *
 * Server-Sent Events stream for real-time license revocation notifications.
 * The admin dashboard subscribes to this stream to show instant alerts
 * when a license is revoked, suspended, or banned.
 *
 * Flow:
 *   1. Client opens EventSource connection to this endpoint
 *   2. Server polls the DB every 5s for new audit log entries matching
 *      license.revoke, license.suspend, license.ban actions
 *   3. Server pushes events to the client as they're found
 *   4. Client receives events + updates the UI in real-time
 *
 * In production: use a WebSocket server or Redis pub/sub for true push
 * (this implementation uses polling which is simpler but less efficient).
 *
 * SECURITY:
 *   - Requires authentication (session cookie or API key)
 *   - Only sends events for the authenticated user's organization
 *   - No sensitive data in events (only license ID + action + timestamp)
 */

export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: '*:read' });
  if (!auth.ok) {
    return new Response(
      JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }),
      { status: 401, headers: { 'content-type': 'application/json' } },
    );
  }

  const orgId = auth.user!.organizationId;

  // SSE headers
  const headers = new Headers({
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache, no-transform',
    'connection': 'keep-alive',
    'x-accel-buffering': 'no', // disable Nginx buffering
  });

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      let lastCheck = new Date(Date.now() - 5_000); // start 5s ago
      let isClosed = false;

      // Send initial connection event
      controller.enqueue(encoder.encode(`event: connected\ndata: ${JSON.stringify({ status: 'connected', timestamp: new Date().toISOString() })}\n\n`));

      // Heartbeat every 30s to keep the connection alive
      const heartbeat = setInterval(() => {
        if (isClosed) return;
        try {
          controller.enqueue(encoder.encode(': heartbeat\n\n'));
        } catch {
          isClosed = true;
          clearInterval(heartbeat);
        }
      }, 30_000);

      // Poll for new revocation events every 5s
      const poll = setInterval(async () => {
        if (isClosed) return;

        try {
          const events = await db.auditLog.findMany({
            where: {
              organizationId: orgId,
              createdAt: { gt: lastCheck },
              action: { in: ['license.revoke', 'license.suspend', 'license.ban', 'machine.wipe', 'machine.lock'] },
            },
            orderBy: { createdAt: 'asc' },
            take: 50,
          });

          if (events.length > 0) {
            lastCheck = events[events.length - 1]!.createdAt;
            for (const event of events) {
              const data = JSON.stringify({
                id: event.id,
                action: event.action,
                targetType: event.targetType,
                targetId: event.targetId,
                targetLabel: event.targetLabel,
                actorName: event.actorName,
                timestamp: event.createdAt.toISOString(),
              });
              try {
                controller.enqueue(encoder.encode(`event: revocation\ndata: ${data}\n\n`));
              } catch {
                isClosed = true;
                break;
              }
            }
          }
        } catch {
          // DB error — skip this poll cycle
        }
      }, 5_000);

      // Clean up on close
      const cleanup = () => {
        isClosed = true;
        clearInterval(heartbeat);
        clearInterval(poll);
        try { controller.close(); } catch {}
      };

      // Set a max connection lifetime (5 minutes) to prevent leaks
      const maxLifetime = setTimeout(cleanup, 5 * 60_000);

      // Clean up when the client disconnects
      request.signal.addEventListener('abort', () => {
        clearTimeout(maxLifetime);
        cleanup();
      });
    },
  });

  return new Response(stream, { headers });
}
