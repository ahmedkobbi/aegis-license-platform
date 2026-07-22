import { Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';

/**
 * Replay protection service — per master spec §10:
 *   "Replay protection on license validation (nonce + timestamp window)"
 *
 * Tracks seen nonces in Redis with a TTL equal to the certificate's
 * max lifetime. If a nonce is seen twice, the second request is rejected.
 *
 * This prevents an attacker from capturing a valid certificate and
 * replaying it (e.g., via a man-in-the-middle or stolen token).
 */

@Injectable()
export class ReplayProtectionService {
  private readonly logger = new Logger(ReplayProtectionService.name);
  private redis: Redis | null = null;

  constructor() {
    const redisUrl = process.env.REDIS_URL;
    if (redisUrl) {
      this.redis = new Redis(redisUrl);
    }
  }

  /**
   * Check + mark a nonce as seen.
   * Returns true if the nonce is fresh (first time seen).
   * Returns false if the nonce was already seen (replay attempt).
   *
   * The TTL is set to 48 hours — longer than any certificate's max
   * lifetime (1 year perpetual certs are refreshed every heartbeat
   * with a new nonce, so the old nonce is stale long before 48h).
   */
  async checkAndMarkNonce(nonce: string, licenseId: string): Promise<boolean> {
    if (!this.redis) {
      // In demo mode without Redis, skip replay protection.
      return true;
    }

    const key = `nonce:${licenseId}:${nonce}`;
    const result = await this.redis.set(key, '1', 'EX', 172_800, 'NX');

    if (result === 'OK') {
      // First time seeing this nonce — fresh.
      return true;
    }

    // Nonce already exists — replay attempt!
    this.logger.warn(`Replay detected: nonce ${nonce} for license ${licenseId} was already used`);
    return false;
  }

  /**
   * Check if a timestamp is within the acceptable window.
   * Per §10: "timestamp window" — reject certs with iat too far in the past.
   */
  isWithinTimestampWindow(iat: number, maxAgeSeconds = 86_400): boolean {
    const now = Math.floor(Date.now() / 1000);
    return iat > now - maxAgeSeconds && iat < now + 60; // 60s clock skew tolerance
  }
}
