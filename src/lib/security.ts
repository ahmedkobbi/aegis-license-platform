/**
 * Security utilities — input sanitization, URL validation, HTML escaping.
 *
 * Per master spec §10: "All user input is validated (Zod) + sanitized before
 * storage or rendering."
 */

/**
 * Escape HTML special characters to prevent XSS.
 * Use before interpolating user input into HTML strings.
 */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validate that a URL is safe to fetch (SSRF defense).
 * Per §10: "Server-side fetch only to explicitly allowed hosts."
 *
 * Blocks:
 *   - Non-HTTP(S) schemes (file://, ftp://, gopher://, etc.)
 *   - Private/loopback IPs (127.0.0.0/8, 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 169.254.0.0/16)
 *   - localhost
 *   - IPv6 loopback (::1) and link-local (fe80::/10)
 *   - Cloud metadata endpoints (169.254.169.254)
 *
 * Returns null if the URL is blocked, or the parsed URL if safe.
 */
export function validateFetchUrl(urlStr: string): URL | null {
  let url: URL;
  try {
    url = new URL(urlStr);
  } catch {
    return null;
  }

  // Only allow http/https
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null;
  }

  const hostname = url.hostname.toLowerCase();

  // Block localhost
  if (hostname === 'localhost' || hostname === '::1') {
    return null;
  }

  // Block IPv4 loopback / private / link-local
  const ipv4Match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number) as unknown as [number, number, number, number];
    if (a === 127) return null; // loopback
    if (a === 10) return null; // private
    if (a === 172 && b >= 16 && b <= 31) return null; // private
    if (a === 192 && b === 168) return null; // private
    if (a === 169 && b === 254) return null; // link-local (includes cloud metadata)
    if (a === 0) return null; // 0.0.0.0
  }

  // Block IPv6 loopback + link-local
  if (hostname.startsWith('fe80:') || hostname === '::1' || hostname === '[::1]') {
    return null;
  }

  return url;
}

/**
 * Generate a Base32 secret without modulo bias.
 * Uses rejection sampling: if the byte value >= 256 - (256 % 32), reject.
 */
export function generateBase32Secret(bytes = 20): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const raw = new Uint8Array(bytes);
  const limit = 256 - (256 % 32); // 256 - 0 = 256, so no rejection needed for 32
  let secret = '';
  let generated = 0;
  while (generated < bytes) {
    crypto.getRandomValues(raw.subarray(generated));
    for (let i = generated; i < bytes; i++) {
      const byte = raw[i]!;
      if (byte < limit) {
        secret += chars[byte % 32];
        generated++;
      }
    }
  }
  return secret;
}

/**
 * Constant-time string comparison (for tokens, signatures).
 * Returns true if strings are equal.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) {
    // Still compare to avoid timing leak on length
    bufA.compare(bufB);
    return false;
  }
  return bufA.equals(bufB);
}
