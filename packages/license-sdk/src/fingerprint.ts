/**
 * Machine fingerprint computation.
 *
 * Per Section 9.2 of the master spec, the fingerprint is computed CLIENT-SIDE
 * by the SDK from a stable combination of hardware identifiers (e.g., machine
 * GUID + disk serial + primary NIC MAC), hashed with SHA-256 — the raw
 * identifiers NEVER leave the machine. The Aegis API only ever sees the hash.
 *
 * The exact identifier mix is platform-specific — see computeFingerprint().
 * The contract is: same physical machine → same hash, forever; different
 * physical machine → wildly different hash.
 */

import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from './bytes.js';

export interface FingerprintInput {
  /** Windows: HKLM\Software\Microsoft\Cryptography\MachineGuid */
  machineGuid?: string;
  /** Linux: /etc/machine-id or /var/lib/dbus/machine-id */
  machineId?: string;
  /** macOS: IOPlatformUUID */
  platformUuid?: string;
  /** Disk serial number (primary OS disk). */
  diskSerial?: string;
  /** Primary NIC MAC address (formatted "aa:bb:cc:dd:ee:ff"). */
  primaryNicMac?: string;
  /** CPU ID — optional, helps discriminate VMs. */
  cpuId?: string;
  /** BIOS / board UUID — optional, very stable when present. */
  biosUuid?: string;
}

/**
 * Compute the SHA-256 fingerprint. The input is JSON-stringified with sorted
 * keys for determinism, prefixed with a domain-separation byte string, then
 * SHA-256'd. Returns "sha256:<hex>".
 *
 * Why sort keys? So that a future addition of (say) `cpuId` doesn't change
 * the existing fingerprint for users who already have one — we only hash
 * the keys that are present at activation time, in a stable order.
 *
 * Why domain separation? So a fingerprint collision against some other
 * system that hashes the same identifiers is astronomically unlikely.
 */
export function computeFingerprint(input: FingerprintInput): string {
  const present: Record<string, string> = {};
  const keys = Object.keys(input).sort() as (keyof FingerprintInput)[];
  for (const k of keys) {
    const v = input[k];
    if (typeof v === 'string' && v.length > 0) {
      present[k] = v.toLowerCase().trim();
    }
  }
  if (Object.keys(present).length === 0) {
    throw new Error('computeFingerprint: at least one stable identifier is required');
  }
  const payload = `aegis.fp.v1:${JSON.stringify(present)}`;
  const hash = sha256(new TextEncoder().encode(payload));
  return `sha256:${bytesToHex(hash)}`;
}

/**
 * Compare a stored fingerprint against a freshly-computed one. Constant-time
 * to avoid timing oracles (matters in adversarial environments — the SDK
 * should treat the fingerprint itself as sensitive).
 */
export function fingerprintsMatch(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= (a.charCodeAt(i) ?? 0) ^ (b.charCodeAt(i) ?? 0);
  }
  return diff === 0;
}
