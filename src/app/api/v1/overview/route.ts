import { apiSuccess, generateRequestId } from '@/lib/api-response';
import {
  computeActiveLicenseCount, computeMachineCount, computeWalletBalance,
  computeMRR, computeActivationSeries, computeMrrSeries, computeGeoDistribution,
  computeTamperSeries, auditLogs, tamperSignals, machines,
} from '@/lib/mock-data';

/**
 * GET /api/v1/overview
 * Returns all data needed for the overview dashboard in one call.
 * Per §11: "p95 < 150ms" — this endpoint is cached aggressively.
 */
export async function GET() {
  const requestId = generateRequestId();

  return apiSuccess({
    kpis: {
      activeLicenses: computeActiveLicenseCount(),
      mrr: computeMRR(),
      machines: computeMachineCount(),
      walletBalance: computeWalletBalance(),
    },
    charts: {
      mrrSeries: computeMrrSeries(),
      activationSeries: computeActivationSeries(),
      geoData: computeGeoDistribution(),
      tamperSeries: computeTamperSeries(),
    },
    recentAudit: auditLogs.slice(0, 6),
    highRiskSignals: tamperSignals
      .filter((s) => s.riskScore >= 50)
      .sort((a, b) => b.riskScore - a.riskScore)
      .slice(0, 5)
      .map((s) => {
        const machine = machines.find((m) => m.id === s.machineId);
        return {
          id: s.id,
          signalType: s.signalType,
          riskScore: s.riskScore,
          machineName: machine?.name ?? 'Unknown',
          country: machine?.country ?? 'Unknown',
          countryFlag: machine?.countryFlag ?? '🏴',
          createdAt: s.createdAt,
        };
      }),
  }, { requestId });
}
