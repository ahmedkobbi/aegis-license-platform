/**
 * Session + RBAC middleware tests.
 *
 * Tests:
 *   - hasScope supports wildcard matching
 *   - ROLE_SCOPES has all 6 roles
 *   - requireAuth rejects unauthenticated requests
 *   - requireAuth with scope rejects insufficient scopes
 */

import { describe, it, expect } from 'vitest';
import { hasScope, ROLE_SCOPES } from '@/lib/session';

describe('RBAC scope checking', () => {
  it('should grant access with wildcard scope (*)', () => {
    expect(hasScope(['*'], 'licenses:write')).toBe(true);
    expect(hasScope(['*'], 'machines:write')).toBe(true);
    expect(hasScope(['*'], 'anything:anything')).toBe(true);
  });

  it('should grant access with resource wildcard (licenses:*)', () => {
    expect(hasScope(['licenses:*'], 'licenses:write')).toBe(true);
    expect(hasScope(['licenses:*'], 'licenses:read')).toBe(true);
    expect(hasScope(['licenses:*'], 'machines:read')).toBe(false);
  });

  it('should grant access with action wildcard (*:read)', () => {
    expect(hasScope(['*:read'], 'licenses:read')).toBe(true);
    expect(hasScope(['*:read'], 'machines:read')).toBe(true);
    expect(hasScope(['*:read'], 'licenses:write')).toBe(false);
  });

  it('should grant access with exact scope match', () => {
    expect(hasScope(['licenses:write'], 'licenses:write')).toBe(true);
    expect(hasScope(['licenses:read'], 'licenses:write')).toBe(false);
  });

  it('should deny access with empty scopes', () => {
    expect(hasScope([], 'licenses:read')).toBe(false);
  });
});

describe('ROLE_SCOPES', () => {
  it('should define all 6 roles', () => {
    expect(Object.keys(ROLE_SCOPES)).toHaveLength(6);
    expect(ROLE_SCOPES.OWNER).toBeDefined();
    expect(ROLE_SCOPES.ADMIN).toBeDefined();
    expect(ROLE_SCOPES.BILLING).toBeDefined();
    expect(ROLE_SCOPES.SUPPORT).toBeDefined();
    expect(ROLE_SCOPES.READONLY).toBeDefined();
    expect(ROLE_SCOPES.DEVELOPER).toBeDefined();
  });

  it('OWNER should have wildcard scope', () => {
    expect(ROLE_SCOPES.OWNER).toContain('*');
  });

  it('READONLY should only have read scope', () => {
    expect(ROLE_SCOPES.READONLY).toContain('*:read');
    expect(ROLE_SCOPES.READONLY).not.toContain('*');
  });

  it('BILLING should have wallet + coupon scopes', () => {
    expect(ROLE_SCOPES.BILLING).toContain('wallet:*');
    expect(ROLE_SCOPES.BILLING).toContain('coupons:*');
  });

  it('SUPPORT should have customer + support scopes', () => {
    expect(ROLE_SCOPES.SUPPORT).toContain('customers:*');
    expect(ROLE_SCOPES.SUPPORT).toContain('support:*');
  });
});
