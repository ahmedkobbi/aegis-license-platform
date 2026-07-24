/**
 * CIDR matching tests.
 *
 * Tests:
 *   - IPv4 exact match (/32)
 *   - IPv4 subnet match (/24)
 *   - IPv4 non-match
 *   - IPv6 match
 *   - Catch-all (0.0.0.0/0)
 *   - isPrivateIp detection
 */

import { describe, it, expect } from 'vitest';
import { isIpInCidr, isPrivateIp, findMatchingCidr } from '@/lib/cidr';

describe('CIDR matching', () => {
  it('should match an IP in a /24 subnet', () => {
    expect(isIpInCidr('192.168.1.100', '192.168.1.0/24')).toBe(true);
    expect(isIpInCidr('192.168.1.1', '192.168.1.0/24')).toBe(true);
    expect(isIpInCidr('192.168.1.255', '192.168.1.0/24')).toBe(true);
  });

  it('should not match an IP outside the subnet', () => {
    expect(isIpInCidr('192.168.2.1', '192.168.1.0/24')).toBe(false);
    expect(isIpInCidr('10.0.0.1', '192.168.1.0/24')).toBe(false);
  });

  it('should match exact IP (/32)', () => {
    expect(isIpInCidr('203.0.113.42', '203.0.113.42/32')).toBe(true);
    expect(isIpInCidr('203.0.113.43', '203.0.113.42/32')).toBe(false);
  });

  it('should match catch-all (0.0.0.0/0)', () => {
    expect(isIpInCidr('8.8.8.8', '0.0.0.0/0')).toBe(true);
    expect(isIpInCidr('192.168.1.1', '0.0.0.0/0')).toBe(true);
  });

  it('should match IPv6 addresses', () => {
    expect(isIpInCidr('::1', '::1/128')).toBe(true);
    expect(isIpInCidr('2001:db8::1', '2001:db8::/32')).toBe(true);
    expect(isIpInCidr('2001:db9::1', '2001:db8::/32')).toBe(false);
  });

  it('should handle invalid input gracefully', () => {
    expect(isIpInCidr('not-an-ip', '192.168.1.0/24')).toBe(false);
    expect(isIpInCidr('192.168.1.1', 'not-a-cidr')).toBe(false);
  });

  it('should find the first matching CIDR', () => {
    const cidrs = ['10.0.0.0/8', '192.168.1.0/24', '0.0.0.0/0'];
    expect(findMatchingCidr('192.168.1.50', cidrs)).toBe('192.168.1.0/24');
    expect(findMatchingCidr('10.1.2.3', cidrs)).toBe('10.0.0.0/8');
    expect(findMatchingCidr('8.8.8.8', cidrs)).toBe('0.0.0.0/0');
    // 172.16.0.1 matches 0.0.0.0/0 (catch-all) — that's correct behavior
    expect(findMatchingCidr('172.16.0.1', cidrs)).toBe('0.0.0.0/0');
  });
});

describe('isPrivateIp', () => {
  it('should detect private IPv4 ranges', () => {
    expect(isPrivateIp('10.0.0.1')).toBe(true);
    expect(isPrivateIp('192.168.1.1')).toBe(true);
    expect(isPrivateIp('172.16.0.1')).toBe(true);
  });

  it('should detect loopback', () => {
    expect(isPrivateIp('127.0.0.1')).toBe(true);
    expect(isPrivateIp('127.1.2.3')).toBe(true);
  });

  it('should detect link-local', () => {
    expect(isPrivateIp('169.254.1.1')).toBe(true);
  });

  it('should detect IPv6 private ranges', () => {
    expect(isPrivateIp('::1')).toBe(true);
    expect(isPrivateIp('fe80::1')).toBe(true);
    expect(isPrivateIp('fc00::1')).toBe(true);
    expect(isPrivateIp('fd00::1')).toBe(true);
  });

  it('should not flag public IPs as private', () => {
    expect(isPrivateIp('8.8.8.8')).toBe(false);
    expect(isPrivateIp('203.0.113.42')).toBe(false);
  });
});
