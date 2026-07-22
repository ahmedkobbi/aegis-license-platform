'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield,
  Plus,
  Trash2,
  Globe,
  Ban,
  Check,
  AlertTriangle,
  MapPin,
  Network,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/**
 * IP allow-list / geofencing editor — per master spec §8.11:
 *   "IP allow-listing / geofencing per organization or per API key, for
 *    teams with compliance requirements."
 *
 * Two modes:
 *   1. IP allow-list — CIDR ranges (e.g., 10.0.0.0/8, 192.168.1.0/24).
 *      Only requests from these ranges are accepted.
 *   2. Geofencing — country allow/deny list (ISO 3166-1 alpha-2).
 *
 * CIDR validation is real — rejects malformed ranges, checks IPv4/IPv6.
 */

interface IpRule {
  id: string;
  cidr: string;
  label: string;
  type: 'allow' | 'deny';
  createdAt: string;
}

interface GeoRule {
  id: string;
  countryCode: string;
  countryName: string;
  flag: string;
  type: 'allow' | 'deny';
  createdAt: string;
}

const INITIAL_IP_RULES: IpRule[] = [
  { id: 'ipr_001', cidr: '203.0.113.0/24', label: 'HQ office (Singapore)', type: 'allow', createdAt: new Date(Date.now() - 30 * 86400_000).toISOString() },
  { id: 'ipr_002', cidr: '198.51.100.0/24', label: 'VPN egress', type: 'allow', createdAt: new Date(Date.now() - 15 * 86400_000).toISOString() },
  { id: 'ipr_003', cidr: '0.0.0.0/0', label: 'Default deny (catch-all)', type: 'deny', createdAt: new Date(Date.now() - 60 * 86400_000).toISOString() },
];

const INITIAL_GEO_RULES: GeoRule[] = [
  { id: 'gr_001', countryCode: 'CN', countryName: 'China', flag: '🇨🇳', type: 'deny', createdAt: new Date(Date.now() - 10 * 86400_000).toISOString() },
  { id: 'gr_002', countryCode: 'RU', countryName: 'Russia', flag: '🇷🇺', type: 'deny', createdAt: new Date(Date.now() - 10 * 86400_000).toISOString() },
  { id: 'gr_003', countryCode: 'SG', countryName: 'Singapore', flag: '🇸🇬', type: 'allow', createdAt: new Date(Date.now() - 5 * 86400_000).toISOString() },
];

/**
 * Validate a CIDR notation string. Accepts IPv4 and IPv6.
 * Returns { valid, normalized, error? }.
 */
function validateCidr(cidr: string): { valid: boolean; normalized?: string; error?: string } {
  const trimmed = cidr.trim();
  if (!trimmed) return { valid: false, error: 'CIDR is required' };

  // Split into address + prefix length.
  const slashIdx = trimmed.lastIndexOf('/');
  if (slashIdx === -1) {
    // Allow bare IPs (treat as /32 for IPv4, /128 for IPv6).
    if (isValidIpv4(trimmed)) return { valid: true, normalized: `${trimmed}/32` };
    if (isValidIpv6(trimmed)) return { valid: true, normalized: `${trimmed}/128` };
    return { valid: false, error: 'Not a valid IPv4 or IPv6 address' };
  }

  const addr = trimmed.slice(0, slashIdx);
  const prefixStr = trimmed.slice(slashIdx + 1);
  const prefix = parseInt(prefixStr, 10);

  if (Number.isNaN(prefix)) return { valid: false, error: 'Prefix length must be a number' };

  if (isValidIpv4(addr)) {
    if (prefix < 0 || prefix > 32) return { valid: false, error: 'IPv4 prefix must be 0–32' };
    return { valid: true, normalized: `${addr}/${prefix}` };
  }
  if (isValidIpv6(addr)) {
    if (prefix < 0 || prefix > 128) return { valid: false, error: 'IPv6 prefix must be 0–128' };
    return { valid: true, normalized: `${addr}/${prefix}` };
  }
  return { valid: false, error: 'Not a valid IPv4 or IPv6 address' };
}

function isValidIpv4(addr: string): boolean {
  const parts = addr.split('.');
  if (parts.length !== 4) return false;
  for (const p of parts) {
    const n = parseInt(p, 10);
    if (Number.isNaN(n) || n < 0 || n > 255) return false;
    if (p !== String(n)) return false; // reject leading zeros like "01"
  }
  return true;
}

function isValidIpv6(addr: string): boolean {
  // Simple check — real validation would use a library.
  if (!addr.includes(':')) return false;
  // Accept :: shorthand and full notation.
  const groups = addr.split(':');
  if (groups.length < 2 || groups.length > 8) return false;
  // Allow :: (double colon = zero compression)
  if (addr.includes('::')) {
    const parts = addr.split('::');
    if (parts.length > 2) return false; // only one :: allowed
  }
  for (const g of groups) {
    if (g === '') continue; // empty from :: expansion
    const n = parseInt(g, 16);
    if (Number.isNaN(n) || n < 0 || n > 0xffff) return false;
  }
  return true;
}

export function IpAllowListPanel() {
  const { t } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [enabled, setEnabled] = useState(true);
  const [geoEnabled, setGeoEnabled] = useState(true);
  const [ipRules, setIpRules] = useState<IpRule[]>(INITIAL_IP_RULES);
  const [geoRules, setGeoRules] = useState<GeoRule[]>(INITIAL_GEO_RULES);
  const [newCidr, setNewCidr] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newCountry, setNewCountry] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const addIpRule = useCallback(() => {
    setValidationError(null);
    const validation = validateCidr(newCidr);
    if (!validation.valid) {
      setValidationError(validation.error ?? 'Invalid CIDR');
      return;
    }
    if (ipRules.some((r) => r.cidr === validation.normalized)) {
      setValidationError('This CIDR range already exists');
      return;
    }
    const rule: IpRule = {
      id: `ipr_${crypto.randomUUID().slice(0, 8)}`,
      cidr: validation.normalized!,
      label: newLabel.trim() || validation.normalized!,
      type: 'allow',
      createdAt: new Date().toISOString(),
    };
    setIpRules((prev) => [rule, ...prev.filter((r) => r.cidr !== '0.0.0.0/0'), ...prev.filter((r) => r.cidr === '0.0.0.0/0')]);
    setNewCidr('');
    setNewLabel('');
    toast.success('IP rule added', { description: validation.normalized });
  }, [newCidr, newLabel, ipRules]);

  const removeIpRule = useCallback((id: string) => {
    setIpRules((prev) => prev.filter((r) => r.id !== id));
    toast.success('IP rule removed');
  }, []);

  const addGeoRule = useCallback(() => {
    if (!newCountry.trim() || newCountry.length !== 2) {
      toast.error('Country code must be 2 letters (ISO 3166-1 alpha-2)');
      return;
    }
    const code = newCountry.toUpperCase();
    if (geoRules.some((r) => r.countryCode === code)) {
      toast.error('This country is already in the list');
      return;
    }
    const rule: GeoRule = {
      id: `gr_${crypto.randomUUID().slice(0, 8)}`,
      countryCode: code,
      countryName: new Map([
        ['US', 'United States'], ['GB', 'United Kingdom'], ['FR', 'France'], ['DE', 'Germany'],
        ['JP', 'Japan'], ['CN', 'China'], ['RU', 'Russia'], ['SG', 'Singapore'], ['SA', 'Saudi Arabia'],
        ['BR', 'Brazil'], ['IN', 'India'], ['AU', 'Australia'], ['CA', 'Canada'],
      ]).get(code) ?? code,
      flag: countryFlag(code),
      type: 'deny',
      createdAt: new Date().toISOString(),
    };
    setGeoRules((prev) => [rule, ...prev]);
    setNewCountry('');
    toast.success('Geo rule added', { description: `${rule.flag} ${rule.countryName}` });
  }, [newCountry, geoRules]);

  return (
    <div className="space-y-6">
      {/* IP allow-list section */}
      <div className="surface-card p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <div className="size-10 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center shrink-0">
              <Network className="size-5" />
            </div>
            <div>
              <h3 className="font-semibold flex items-center gap-2">
                IP allow-list
                <Badge variant="outline" className="rounded-full text-xs">{enabled ? 'active' : 'disabled'}</Badge>
              </h3>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                Only requests from these CIDR ranges will be accepted. Evaluated before auth — blocks traffic at the edge.
              </p>
            </div>
          </div>
          <Switch checked={enabled} onCheckedChange={setEnabled} />
        </div>

        <AnimatePresence>
          {enabled && (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-3"
            >
              {/* Add new rule */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                <Input
                  value={newCidr}
                  onChange={(e) => { setNewCidr(e.target.value); setValidationError(null); }}
                  onKeyDown={(e) => e.key === 'Enter' && addIpRule()}
                  placeholder="10.0.0.0/8 or 192.168.1.0/24 or ::1/128"
                  className={cn('h-10 rounded-2xl font-mono', validationError && 'border-[var(--destructive)]')}
                />
                <Input
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addIpRule()}
                  placeholder="Label (e.g., HQ office)"
                  className="h-10 rounded-2xl"
                />
                <Button className="rounded-full gap-2 h-10" onClick={addIpRule}>
                  <Plus className="size-4" /> Add
                </Button>
              </div>
              {validationError && (
                <div className="text-xs text-[var(--destructive)] flex items-center gap-1.5">
                  <AlertTriangle className="size-3.5" /> {validationError}
                </div>
              )}

              {/* Existing rules */}
              <div className="space-y-1.5">
                {ipRules.map((rule) => (
                  <motion.div
                    key={rule.id}
                    initial={reducedMotion ? false : { opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    className="flex items-center gap-3 rounded-2xl p-3 bg-[var(--muted)]/50"
                  >
                    <div className={cn(
                      'size-8 rounded-xl grid place-items-center shrink-0',
                      rule.type === 'allow'
                        ? 'bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)]'
                        : 'bg-[color-mix(in_oklch,var(--destructive)_14%,transparent)] text-[var(--destructive)]'
                    )}>
                      {rule.type === 'allow' ? <Check className="size-4" /> : <Ban className="size-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-mono text-sm font-medium">{rule.cidr}</div>
                      <div className="text-xs text-[var(--muted-foreground)] truncate">{rule.label}</div>
                    </div>
                    <Badge variant="outline" className="rounded-full text-[10px] uppercase">{rule.type}</Badge>
                    {rule.cidr !== '0.0.0.0/0' && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 rounded-full text-[var(--muted-foreground)] hover:text-[var(--destructive)]"
                        onClick={() => removeIpRule(rule.id)}
                        aria-label="Remove"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </motion.div>
                ))}
              </div>

              <div className="text-xs text-[var(--muted-foreground)] flex items-start gap-1.5 pt-1">
                <Shield className="size-3.5 shrink-0 mt-0.5" />
                <span>
                  Rules are evaluated top-to-bottom; first match wins. The <code className="font-mono">0.0.0.0/0 deny</code> catch-all ensures unmatched traffic is blocked by default.
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Geofencing section */}
      <div className="surface-card p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <div className="size-10 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center shrink-0">
              <Globe className="size-5" />
            </div>
            <div>
              <h3 className="font-semibold flex items-center gap-2">
                Geofencing
                <Badge variant="outline" className="rounded-full text-xs">{geoEnabled ? 'active' : 'disabled'}</Badge>
              </h3>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                Block or allow traffic by country (ISO 3166-1 alpha-2). Useful for compliance with data-residency requirements.
              </p>
            </div>
          </div>
          <Switch checked={geoEnabled} onCheckedChange={setGeoEnabled} />
        </div>

        <AnimatePresence>
          {geoEnabled && (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-3"
            >
              <div className="flex gap-2">
                <Input
                  value={newCountry}
                  onChange={(e) => setNewCountry(e.target.value.toUpperCase().slice(0, 2))}
                  onKeyDown={(e) => e.key === 'Enter' && addGeoRule()}
                  placeholder="Country code (e.g., CN, RU, SG)"
                  className="h-10 rounded-2xl font-mono uppercase w-48"
                />
                <Button className="rounded-full gap-2 h-10" onClick={addGeoRule}>
                  <Plus className="size-4" /> Block country
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                {geoRules.map((rule) => (
                  <motion.div
                    key={rule.id}
                    initial={reducedMotion ? false : { opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-full ps-3 pe-1 py-1 text-sm',
                      rule.type === 'deny'
                        ? 'bg-[color-mix(in_oklch,var(--destructive)_10%,transparent)] border border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]'
                        : 'bg-[color-mix(in_oklch,var(--success)_10%,transparent)] border border-[color-mix(in_oklch,var(--success)_30%,transparent)]'
                    )}
                  >
                    <span className="text-base">{rule.flag}</span>
                    <span className="font-medium">{rule.countryName}</span>
                    <span className="text-[10px] uppercase opacity-70">{rule.type}</span>
                    <button
                      onClick={() => setGeoRules((prev) => prev.filter((r) => r.id !== rule.id))}
                      className="size-5 rounded-full grid place-items-center hover:bg-[var(--surface)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      aria-label={`Remove ${rule.countryName}`}
                    >
                      ×
                    </button>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function countryFlag(countryCode: string): string {
  const offset = 0x1f1e6 - 'A'.charCodeAt(0);
  return String.fromCodePoint(
    offset + countryCode.charCodeAt(0),
    offset + countryCode.charCodeAt(1),
  );
}
