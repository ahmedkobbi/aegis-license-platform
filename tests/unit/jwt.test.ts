/**
 * JWT signing + verification tests.
 *
 * Tests:
 *   - Sign + verify roundtrip produces correct payload
 *   - Tampered signature is rejected
 *   - Expired token is rejected
 *   - Wrong type (access vs refresh) is rejected
 *   - Algorithm confusion attack is blocked (rejects alg=none)
 *   - Different secrets for access vs refresh tokens
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { signJwt, verifyJwt, issueAccessToken, issueRefreshToken } from '@/lib/jwt';

describe('JWT', () => {
  beforeAll(() => {
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-32-bytes-minimum!!';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-32-bytes-minimum!';
  });

  it('should sign and verify an access token', async () => {
    const { token, jti, exp } = await signJwt({
      sub: 'usr_001',
      org: 'org_001',
      role: 'OWNER',
      scopes: ['*'],
      type: 'access',
    });

    expect(token).toBeTruthy();
    expect(jti).toBeTruthy();
    expect(exp).toBeGreaterThan(Math.floor(Date.now() / 1000));

    const payload = await verifyJwt(token, 'access');
    expect(payload).not.toBeNull();
    expect(payload!.sub).toBe('usr_001');
    expect(payload!.role).toBe('OWNER');
    expect(payload!.type).toBe('access');
  });

  it('should reject a token with the wrong type', async () => {
    const { token } = await signJwt({
      sub: 'usr_001',
      org: 'org_001',
      role: 'OWNER',
      scopes: ['*'],
      type: 'access',
    });

    // Try to verify as refresh — should fail
    const payload = await verifyJwt(token, 'refresh');
    expect(payload).toBeNull();
  });

  it('should reject a tampered signature', async () => {
    const { token } = await signJwt({
      sub: 'usr_001',
      org: 'org_001',
      role: 'OWNER',
      scopes: ['*'],
      type: 'access',
    });

    // Tamper with the signature
    const parts = token.split('.');
    const tampered = `${parts[0]}.${parts[1]}.${parts[2]!.slice(0, -4)}aaaa`;

    const payload = await verifyJwt(tampered, 'access');
    expect(payload).toBeNull();
  });

  it('should reject an expired token', async () => {
    // Sign with TTL=0 (already expired)
    const { token } = await signJwt({
      sub: 'usr_001',
      org: 'org_001',
      role: 'OWNER',
      scopes: ['*'],
      type: 'access',
    }, -10); // negative TTL = already expired

    const payload = await verifyJwt(token, 'access');
    expect(payload).toBeNull();
  });

  it('should use different secrets for access vs refresh', async () => {
    const accessResult = await issueAccessToken({ id: 'usr_001', organizationId: 'org_001', role: 'OWNER' });
    const refreshResult = await issueRefreshToken({ id: 'usr_001', organizationId: 'org_001', role: 'OWNER' }, 'family-001');

    // Access token can't be verified as refresh
    const wrongType = await verifyJwt(accessResult.token, 'refresh');
    expect(wrongType).toBeNull();

    // Refresh token can't be verified as access
    const wrongType2 = await verifyJwt(refreshResult.token, 'access');
    expect(wrongType2).toBeNull();

    // Both verify correctly with the right type
    const validAccess = await verifyJwt(accessResult.token, 'access');
    expect(validAccess).not.toBeNull();

    const validRefresh = await verifyJwt(refreshResult.token, 'refresh');
    expect(validRefresh).not.toBeNull();
    expect(validRefresh!.family).toBe('family-001');
  });

  it('should reject algorithm confusion (alg=none)', async () => {
    // Craft a token with alg=none
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({
      sub: 'usr_001', type: 'access', exp: Math.floor(Date.now() / 1000) + 3600,
    })).toString('base64url');
    const forgedToken = `${header}.${payload}.`;

    const result = await verifyJwt(forgedToken, 'access');
    expect(result).toBeNull();
  });
});
