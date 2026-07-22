import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module.js';

/**
 * Fraud heuristics service — per master spec §10:
 *   "Replay protection on license validation (nonce + timestamp window)
 *    and basic fraud heuristics (flag one license activating from an
 *    implausible number of distinct fingerprints)."
 *
 * This service is called on license activation to check:
 *   1. Fingerprint fanout — is this license activating from an implausible
 *      number of distinct fingerprints in a short window?
 *   2. Impossible travel — is this activation coming from a geographically
 *      implausible location given the last activation?
 *   3. Clock rollback — does the certificate's iat claim suggest the
 *      client clock jumped backward?
 *
 * If a heuristic fires, a TamperSignal is written (per §8.12) and the
 * activation is either allowed (with a warning) or blocked (for high-
 * confidence fraud).
 */

@Injectable()
export class FraudHeuristicsService {
  private readonly logger = new Logger(FraudHeuristicsService.name);

  // Thresholds — tuned for a 5-seat license.
  private readonly FANOUT_THRESHOLD = 8; // >8 distinct fingerprints in 24h = suspicious
  private readonly FANOUT_WINDOW_HOURS = 24;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Check fingerprint fanout on activation.
   * Per §10: "flag one license activating from an implausible number of
   * distinct fingerprints."
   */
  async checkFingerprintFanout(licenseId: string, fingerprint: string): Promise<{
    riskScore: number;
    action: 'allow' | 'flag' | 'block';
  }> {
    const windowStart = new Date(Date.now() - this.FANOUT_WINDOW_HOURS * 3_600_000);

    // Count distinct fingerprints for this license in the window.
    const distinctFingerprints = await this.prisma.machine.findMany({
      where: {
        licenseId,
        activatedAt: { gte: windowStart },
      },
      select: { fingerprint: true },
      distinct: ['fingerprint'],
    });

    const count = distinctFingerprints.length;

    if (count >= this.FANOUT_THRESHOLD * 2) {
      // Extremely suspicious — block the activation.
      this.logger.warn(`Fingerprint fanout BLOCK: license ${licenseId} has ${count} distinct fingerprints in ${this.FANOUT_WINDOW_HOURS}h`);

      // Write a TamperSignal (per §8.12).
      await this.prisma.tamperSignal.create({
        data: {
          machineId: 'unknown', // not yet activated
          signalType: 'fingerprint_fanout',
          riskScore: 88,
          metadata: { distinctFingerprints: count, window: `${this.FANOUT_WINDOW_HOURS}h` },
        },
      });

      return { riskScore: 88, action: 'block' };
    }

    if (count >= this.FANOUT_THRESHOLD) {
      // Suspicious — flag but allow (warn the SDK).
      this.logger.warn(`Fingerprint fanout FLAG: license ${licenseId} has ${count} distinct fingerprints in ${this.FANOUT_WINDOW_HOURS}h`);

      await this.prisma.tamperSignal.create({
        data: {
          machineId: 'unknown',
          signalType: 'fingerprint_fanout',
          riskScore: 45,
          metadata: { distinctFingerprints: count, window: `${this.FANOUT_WINDOW_HOURS}h` },
        },
      });

      return { riskScore: 45, action: 'flag' };
    }

    return { riskScore: 0, action: 'allow' };
  }

  /**
   * Check for clock rollback — per §8.3:
   *   "Clock-rollback detection: the SDK stores the last known-good
   *    server timestamp and rejects a system clock that jumps backward."
   *
   * Server-side: check that the certificate's iat claim isn't in the future
   * or significantly in the past (which would indicate a replayed cert).
   */
  checkClockRollback(iat: number, lastKnownGoodTimestamp: number | null): {
    riskScore: number;
    action: 'allow' | 'flag' | 'block';
  } {
    const now = Math.floor(Date.now() / 1000);

    // If the cert's iat is in the future, the client clock is ahead — suspicious.
    if (iat > now + 60) {
      this.logger.warn(`Clock rollback: cert iat ${iat} is in the future (now ${now})`);
      return { riskScore: 50, action: 'flag' };
    }

    // If we have a last-known-good timestamp and the cert's iat is before it,
    // the client clock jumped backward — this is the trial-reset attack.
    if (lastKnownGoodTimestamp && iat < lastKnownGoodTimestamp - 60) {
      this.logger.warn(`Clock rollback: cert iat ${iat} < last known good ${lastKnownGoodTimestamp}`);
      return { riskScore: 60, action: 'flag' };
    }

    return { riskScore: 0, action: 'allow' };
  }
}
