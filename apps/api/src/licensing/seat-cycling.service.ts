import { Injectable, Logger, TooManyRequestsException } from '@nestjs/common';
import { Redis } from 'ioredis';

/**
 * Seat-cycling protection service — per master spec §8.3:
 *   "Self-service deactivation to free a seat, rate-limited/cooldown-
 *    protected against seat-cycling abuse."
 * Per §9.2:
 *   "Deactivate: POST /v1/licenses/deactivate frees the seat; rate-limited
 *    to prevent seat-cycling abuse."
 *
 * Seat-cycling attack: a user with a 1-seat license activates on machine A,
 * deactivates, activates on machine B, deactivates, activates on machine C,
 * etc. — effectively giving unlimited machines access to a 1-seat license.
 *
 * Defense: after deactivation, the same fingerprint can't re-activate for
 * a cooldown period (default 24 hours). Different fingerprints CAN activate
 * (that's legitimate seat transfer), but the deactivated one is locked out
 * for the cooldown.
 */

@Injectable()
export class SeatCyclingProtectionService {
  private readonly logger = new Logger(SeatCyclingProtectionService.name);
  private redis: Redis | null = null;

  private readonly COOLDOWN_SECONDS = 86_400; // 24 hours

  constructor() {
    const redisUrl = process.env.REDIS_URL;
    if (redisUrl) {
      this.redis = new Redis(redisUrl);
    }
  }

  /**
   * Called on deactivation — marks the fingerprint as in-cooldown.
   */
  async markDeactivated(licenseId: string, fingerprint: string): Promise<void> {
    if (!this.redis) return;

    const key = `cooldown:${licenseId}:${fingerprint}`;
    await this.redis.setex(key, this.COOLDOWN_SECONDS, Date.now().toString());
    this.logger.log(`Cooldown started: ${fingerprint.slice(0, 16)}... for license ${licenseId} (${this.COOLDOWN_SECONDS}s)`);
  }

  /**
   * Called on activation — checks if the fingerprint is in cooldown.
   * Throws TooManyRequestsException if in cooldown.
   */
  async checkActivation(licenseId: string, fingerprint: string): Promise<void> {
    if (!this.redis) return;

    const key = `cooldown:${licenseId}:${fingerprint}`;
    const remaining = await this.redis.ttl(key);

    if (remaining > 0) {
      this.logger.warn(`Seat-cycling blocked: ${fingerprint.slice(0, 16)}... for license ${licenseId} (${remaining}s remaining)`);
      throw new TooManyRequestsException(
        `This machine was deactivated recently. Please wait ${Math.ceil(remaining / 3600)} hours before re-activating, or contact support.`,
      );
    }
  }

  /**
   * Admin override — clear the cooldown for a specific fingerprint.
   * Used when an admin manually approves a re-activation.
   */
  async clearCooldown(licenseId: string, fingerprint: string): Promise<void> {
    if (!this.redis) return;
    const key = `cooldown:${licenseId}:${fingerprint}`;
    await this.redis.del(key);
    this.logger.log(`Cooldown cleared: ${fingerprint.slice(0, 16)}... for license ${licenseId}`);
  }
}
