import { apiSuccess, generateRequestId } from '@/lib/api-response';

/**
 * GET /api/v1/auth/sessions — per §8.1: "Session/device management: list
 * active sessions, revoke individually."
 * DELETE /api/v1/auth/sessions/:id — revoke a single session.
 */
export async function GET() {
  const requestId = generateRequestId();
  return apiSuccess({
    sessions: [
      { id: 'ses_001', device: 'Chrome 131 / macOS', ip: '203.0.113.42', location: 'Singapore', lastActive: new Date().toISOString(), current: true },
      { id: 'ses_002', device: 'Atlas Desktop / Windows', ip: '203.0.113.42', location: 'Singapore', lastActive: new Date(Date.now() - 15 * 60_000).toISOString(), current: false },
      { id: 'ses_003', device: 'Safari / iPhone', ip: '203.0.113.43', location: 'Singapore', lastActive: new Date(Date.now() - 3 * 3600_000).toISOString(), current: false },
    ],
  }, { requestId });
}

export async function DELETE(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('id');
  if (!sessionId) return apiSuccess({ revoked: false, reason: 'No session ID' }, { requestId });
  // In production: mark RefreshToken as revoked.
  return apiSuccess({ revoked: true, sessionId }, { requestId });
}
