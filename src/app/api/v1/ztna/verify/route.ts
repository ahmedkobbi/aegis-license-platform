import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { ztnaConfig } from '@/lib/enterprise-features';

/**
 * POST /api/v1/ztna/verify
 * #10: Zero-Trust Network Access — verifies device posture + step-up auth.
 */
export async function POST(request: Request) {
  const requestId = generateRequestId();
  const body = await request.json().catch(() => ({}));
  const { action, deviceFingerprint } = body as { action?: string; deviceFingerprint?: string };

  // Check if action requires step-up auth
  const requiresStepUp = ztnaConfig.stepUpAuthActions.includes(action ?? '');

  // Check device posture (mock — in production: check against device cert registry)
  const device = ztnaConfig.lastVerifiedDevices.find((d) => d.deviceId === deviceFingerprint);
  const postureOk = device ? device.postureScore >= 70 : false;
  const trusted = device?.trusted ?? false;

  return apiSuccess({
    allowed: postureOk && trusted,
    requiresStepUp,
    postureScore: device?.postureScore ?? 0,
    postureChecks: ztnaConfig.postureChecks,
    sessionTimeoutMin: 15,
    reason: !postureOk ? 'Device posture below threshold' : !trusted ? 'Device not trusted' : 'OK',
  }, { requestId });
}
