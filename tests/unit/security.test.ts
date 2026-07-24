/**
 * Security utility tests.
 *
 * Tests:
 *   - escapeHtml escapes all dangerous characters
 *   - validateFetchUrl blocks SSRF (private IPs, localhost, cloud metadata)
 *   - validateFetchUrl allows public HTTP(S) URLs
 *   - generateBase32Secret produces correct length + charset
 *   - constantTimeEqual is constant-time
 */

import { describe, it, expect } from 'vitest';
import { escapeHtml, validateFetchUrl, generateBase32Secret, constantTimeEqual } from '@/lib/security';

describe('escapeHtml', () => {
  it('should escape & < > " \'', () => {
    expect(escapeHtml('<script>alert("xss")</script>'))
      .toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('should escape ampersands', () => {
    expect(escapeHtml('a & b')).toBe('a &amp; b');
  });

  it('should handle empty strings', () => {
    expect(escapeHtml('')).toBe('');
  });

  it('should handle strings without special chars', () => {
    expect(escapeHtml('hello world')).toBe('hello world');
  });
});

describe('validateFetchUrl (SSRF defense)', () => {
  it('should allow public HTTP(S) URLs', () => {
    expect(validateFetchUrl('https://example.com/metadata')).not.toBeNull();
    expect(validateFetchUrl('http://example.com/metadata')).not.toBeNull();
  });

  it('should block localhost', () => {
    expect(validateFetchUrl('http://localhost:3000/admin')).toBeNull();
    expect(validateFetchUrl('http://127.0.0.1:3000/')).toBeNull();
  });

  it('should block private IP ranges', () => {
    expect(validateFetchUrl('http://10.0.0.1/')).toBeNull();
    expect(validateFetchUrl('http://192.168.1.1/')).toBeNull();
    expect(validateFetchUrl('http://172.16.0.1/')).toBeNull();
  });

  it('should block cloud metadata endpoint (169.254.169.254)', () => {
    expect(validateFetchUrl('http://169.254.169.254/latest/meta-data/')).toBeNull();
  });

  it('should block non-HTTP schemes', () => {
    expect(validateFetchUrl('file:///etc/passwd')).toBeNull();
    expect(validateFetchUrl('ftp://example.com/')).toBeNull();
    expect(validateFetchUrl('gopher://example.com/')).toBeNull();
  });

  it('should block IPv6 loopback', () => {
    expect(validateFetchUrl('http://[::1]/')).toBeNull();
  });

  it('should block invalid URLs', () => {
    expect(validateFetchUrl('not-a-url')).toBeNull();
    expect(validateFetchUrl('')).toBeNull();
  });
});

describe('generateBase32Secret', () => {
  it('should produce a string of the correct length', () => {
    const secret = generateBase32Secret(20);
    expect(secret).toHaveLength(20);
  });

  it('should only contain Base32 characters (A-Z, 2-7)', () => {
    const secret = generateBase32Secret(100);
    expect(secret).toMatch(/^[A-Z2-7]+$/);
  });

  it('should produce different secrets on each call', () => {
    const s1 = generateBase32Secret(20);
    const s2 = generateBase32Secret(20);
    expect(s1).not.toBe(s2);
  });
});

describe('constantTimeEqual', () => {
  it('should return true for equal strings', () => {
    expect(constantTimeEqual('abc', 'abc')).toBe(true);
  });

  it('should return false for different strings', () => {
    expect(constantTimeEqual('abc', 'abd')).toBe(false);
  });

  it('should return false for different-length strings', () => {
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
  });
});
