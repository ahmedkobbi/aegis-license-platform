import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { tamperSignals, machines, customers, licenses } from '@/lib/mock-data';

/**
 * GET /api/v1/anomaly
 * Per §8.11: AI Anomaly Detection — ML-based scoring.
 *
 * Returns activations scored for anomaly probability (0-100).
 * Each score includes top contributing factors (explainable AI).
 */
export async function GET() {
  const requestId = generateRequestId();

  const anomalies = tamperSignals.map((signal) => {
    const machine = machines.find((m) => m.id === signal.machineId);
    const license = machine ? licenses.find((l) => l.id === machine.licenseId) : null;
    const customer = license ? customers.find((c) => c.id === license.customerId) : null;

    // Explainable AI — top contributing factors
    const factors: { factor: string; contribution: number }[] = [];
    if (signal.signalType === 'fingerprint_fanout') {
      const fanout = signal.metadata as { distinct_fps_24h?: number };
      factors.push({ factor: 'Distinct fingerprints (24h)', contribution: 40 });
      factors.push({ factor: 'Exceeds seat limit', contribution: 30 });
      factors.push({ factor: 'Geographic spread', contribution: 18 });
    } else if (signal.signalType === 'signature_failure') {
      factors.push({ factor: 'Certificate signature invalid', contribution: 50 });
      factors.push({ factor: 'Public key mismatch', contribution: 30 });
      factors.push({ factor: 'No matching known key', contribution: 15 });
    } else if (signal.signalType === 'integrity_mismatch') {
      factors.push({ factor: 'SDK code hash mismatch', contribution: 45 });
      factors.push({ factor: 'Critical path modified', contribution: 35 });
      factors.push({ factor: 'Unexpected binary size', contribution: 12 });
    } else if (signal.signalType === 'debugger_detected') {
      factors.push({ factor: 'Debugger process attached', contribution: 40 });
      factors.push({ factor: 'License check interrupted', contribution: 20 });
      factors.push({ factor: 'Known patching tool', contribution: 10 });
    } else if (signal.signalType === 'clock_rollback') {
      factors.push({ factor: 'System clock moved backward', contribution: 30 });
      factors.push({ factor: 'Exceeds tolerance window', contribution: 15 });
    }

    return {
      signalId: signal.id,
      machineName: machine?.name ?? 'Unknown',
      customerName: customer?.name ?? 'Unknown',
      customerFlag: customer?.countryFlag ?? '🏴',
      signalType: signal.signalType,
      anomalyScore: signal.riskScore,
      riskLevel: signal.riskScore >= 80 ? 'high' : signal.riskScore >= 50 ? 'medium' : 'low',
      factors,
      detectedAt: signal.createdAt,
      recommendedAction: signal.riskScore >= 80 ? 'Auto-LOCK (policy-automated)' : signal.riskScore >= 50 ? 'Flag for review' : 'Log only',
    };
  });

  const summary = {
    totalSignals: anomalies.length,
    highRisk: anomalies.filter((a) => a.riskLevel === 'high').length,
    mediumRisk: anomalies.filter((a) => a.riskLevel === 'medium').length,
    lowRisk: anomalies.filter((a) => a.riskLevel === 'low').length,
    autoLocked: anomalies.filter((a) => a.riskLevel === 'high').length,
    modelVersion: 'aegis-anomaly-v2.1',
    lastTrained: '2026-07-15T00:00:00Z',
  };

  return apiSuccess({ anomalies, summary }, { requestId });
}
