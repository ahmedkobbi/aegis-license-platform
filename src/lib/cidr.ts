/**
 * CIDR matching utilities for ZTNA IP allowlist.
 *
 * Per §10: "Zero Trust Network Access — every admin request is evaluated
 * against device posture + IP allowlist + context MFA."
 *
 * Supports both IPv4 and IPv6 CIDR notation.
 */

/**
 * Parse an IPv4 address into a 32-bit unsigned integer.
 * Returns null if invalid.
 */
function parseIpv4(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    const octet = parseInt(part, 10);
    if (isNaN(octet) || octet < 0 || octet > 255) return null;
    result = (result << 8) | octet;
  }
  // Convert to unsigned
  return result >>> 0;
}

/**
 * Parse an IPv6 address into a Uint8Array(16).
 * Returns null if invalid.
 */
function parseIpv6(ip: string): Uint8Array | null {
  // Handle :: shorthand
  const halves = ip.split('::');
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 ? (halves[1] ? halves[1].split(':') : []) : [];

  // IPv4-mapped IPv6 (::ffff:192.168.1.1)
  if (right.length > 0 && right[right.length - 1]!.includes('.')) {
    const ipv4Part = right.pop()!;
    const ipv4 = parseIpv4(ipv4Part);
    if (ipv4 === null) return null;
    right.push(((ipv4 >> 16) & 0xffff).toString(16));
    right.push((ipv4 & 0xffff).toString(16));
  }

  const totalGroups = left.length + right.length;
  if (halves.length === 1 && totalGroups !== 8) return null;
  if (halves.length === 2 && totalGroups > 7) return null;

  const missingGroups = halves.length === 2 ? 8 - totalGroups : 0;
  const groups = [...left, ...Array(missingGroups).fill('0'), ...right];

  if (groups.length !== 8) return null;

  const bytes = new Uint8Array(16);
  for (let i = 0; i < 8; i++) {
    const group = parseInt(groups[i]!, 16);
    if (isNaN(group) || group < 0 || group > 0xffff) return null;
    bytes[i * 2] = (group >> 8) & 0xff;
    bytes[i * 2 + 1] = group & 0xff;
  }
  return bytes;
}

/**
 * Check if an IP address is in a CIDR range.
 * Supports both IPv4 and IPv6.
 *
 * @param ip - The IP address to check
 * @param cidr - The CIDR range (e.g., "192.168.1.0/24" or "::1/128")
 * @returns true if the IP is in the range
 */
export function isIpInCidr(ip: string, cidr: string): boolean {
  const [cidrIp, cidrPrefixStr] = cidr.split('/');
  if (!cidrIp || !cidrPrefixStr) return false;
  const prefix = parseInt(cidrPrefixStr, 10);
  if (isNaN(prefix) || prefix < 0) return false;

  // Try IPv4 first
  const ipV4 = parseIpv4(ip);
  const cidrV4 = parseIpv4(cidrIp);
  if (ipV4 !== null && cidrV4 !== null) {
    if (prefix > 32) return false;
    if (prefix === 0) return true;
    const mask = prefix === 32 ? 0xffffffff : (~0 << (32 - prefix)) >>> 0;
    return (ipV4 & mask) === (cidrV4 & mask);
  }

  // Try IPv6
  const ipV6 = parseIpv6(ip);
  const cidrV6 = parseIpv6(cidrIp);
  if (ipV6 && cidrV6) {
    if (prefix > 128) return false;
    if (prefix === 0) return true;
    // Compare byte by byte
    const fullBytes = Math.floor(prefix / 8);
    const remainingBits = prefix % 8;
    for (let i = 0; i < fullBytes; i++) {
      if (ipV6[i] !== cidrV6[i]) return false;
    }
    if (remainingBits > 0 && fullBytes < 16) {
      const mask = (0xff << (8 - remainingBits)) & 0xff;
      if ((ipV6[fullBytes]! & mask) !== (cidrV6[fullBytes]! & mask)) return false;
    }
    return true;
  }

  // IP version mismatch (e.g., IPv4 IP against IPv6 CIDR)
  return false;
}

/**
 * Check if an IP is in any of the provided CIDR ranges.
 * Returns the first matching CIDR (or null if no match).
 */
export function findMatchingCidr(ip: string, cidrs: string[]): string | null {
  for (const cidr of cidrs) {
    if (isIpInCidr(ip, cidr)) return cidr;
  }
  return null;
}

/**
 * Check if an IP is a private/loopback address (RFC 1918 + special-use).
 * Used to determine if a request is from an internal network.
 */
export function isPrivateIp(ip: string): boolean {
  // IPv4 loopback
  if (ip === '127.0.0.1' || ip.startsWith('127.')) return true;
  // IPv4 private
  if (ip.startsWith('10.')) return true;
  if (ip.startsWith('192.168.')) return true;
  if (ip.match(/^172\.(1[6-9]|2\d|3[01])\./)) return true;
  // IPv4 link-local
  if (ip.startsWith('169.254.')) return true;
  // IPv6 loopback
  if (ip === '::1') return true;
  // IPv6 link-local
  if (ip.startsWith('fe80:')) return true;
  // IPv6 unique local
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
  return false;
}
