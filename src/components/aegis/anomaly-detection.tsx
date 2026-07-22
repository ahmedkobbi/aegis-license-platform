'use client';

import { motion } from 'framer-motion';
import {
  Plane,
  MapPin,
  Zap,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/**
 * Anomaly detection panel — per master spec §8.11:
 *   "Device trust & anomaly detection: flag/alert on impossible-travel
 *    logins, a login from a brand-new country, or a burst of activations
 *    across unrelated fingerprints."
 *
 * Three signal types, each with its own risk scoring and recommended action.
 */

type AnomalyType = 'impossible_travel' | 'new_country' | 'activation_burst';

interface Anomaly {
  id: string;
  type: AnomalyType;
  severity: 'low' | 'medium' | 'high';
  customer: string;
  customerId: string;
  country: string;
  flag: string;
  detectedAt: string;
  details: Record<string, string>;
  action: string;
}

const ANOMALIES: Anomaly[] = [
  {
    id: 'ano_001',
    type: 'impossible_travel',
    severity: 'high',
    customer: 'Amelia Tan',
    customerId: 'cus_001',
    country: 'Singapore → France',
    flag: '🇸🇬 → 🇫🇷',
    detectedAt: new Date(Date.now() - 45 * 60_000).toISOString(),
    details: {
      'Login 1': 'Singapore · 14:32 SGT · IP 203.0.113.42',
      'Login 2': 'Paris · 14:48 CET · IP 82.64.12.91',
      'Distance': '10,732 km in 16 min',
      'Required speed': '40,095 km/h (impossible)',
    },
    action: 'Force re-auth + flag device',
  },
  {
    id: 'ano_002',
    type: 'new_country',
    severity: 'medium',
    customer: 'Hiroshi Sato',
    customerId: 'cus_008',
    country: 'Japan → Russia',
    flag: '🇯🇵 → 🇷🇺',
    detectedAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
    details: {
      'Account country': 'Japan (established 420 days ago)',
      'New login from': 'Moscow, Russia',
      'IP': '188.42.91.55',
      'User agent': 'Aegis-SDK/3.4.1 Electron/32',
    },
    action: 'Email security alert + require MFA',
  },
  {
    id: 'ano_003',
    type: 'activation_burst',
    severity: 'high',
    customer: 'Chen Wei',
    customerId: 'cus_003',
    country: 'China',
    flag: '🇨🇳',
    detectedAt: new Date(Date.now() - 6 * 3600_000).toISOString(),
    details: {
      'License': 'AEGIS-9QRT-4WZL-7MBC-2XNP (5 seats)',
      'Activations in 24h': '12 distinct fingerprints',
      'Distinct countries': '4 (CN, VN, ID, PH)',
      'Pattern': 'consistent with key sharing / piracy',
    },
    action: 'Auto-LOCK pending review',
  },
  {
    id: 'ano_004',
    type: 'new_country',
    severity: 'low',
    customer: 'Bruno Marchand',
    customerId: 'cus_002',
    country: 'France → Canada',
    flag: '🇫🇷 → 🇨🇦',
    detectedAt: new Date(Date.now() - 24 * 3600_000).toISOString(),
    details: {
      'Account country': 'France',
      'New login from': 'Montréal, Canada',
      'Plausible': 'Business trip — same user agent',
    },
    action: 'Log only (low risk)',
  },
];

const TYPE_META: Record<AnomalyType, { label: string; icon: React.ComponentType<{ className?: string }>; color: string }> = {
  impossible_travel: { label: 'Impossible travel', icon: Plane, color: 'var(--destructive)' },
  new_country: { label: 'New-country login', icon: MapPin, color: 'var(--warning)' },
  activation_burst: { label: 'Activation burst', icon: Zap, color: 'var(--destructive)' },
};

export function AnomalyDetectionPanel() {
  const { locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();

  const high = ANOMALIES.filter((a) => a.severity === 'high').length;
  const medium = ANOMALIES.filter((a) => a.severity === 'medium').length;
  const low = ANOMALIES.filter((a) => a.severity === 'low').length;

  return (
    <div className="space-y-4">
      {/* Summary tiles */}
      <div className="grid grid-cols-3 gap-3">
        <SummaryTile label="High risk" value={high} color="var(--destructive)" icon={ShieldAlert} />
        <SummaryTile label="Medium" value={medium} color="var(--warning)" icon={AlertTriangle} />
        <SummaryTile label="Low / logged" value={low} color="var(--muted-foreground)" icon={Clock} />
      </div>

      {/* Anomaly cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {ANOMALIES.map((a, i) => {
          const meta = TYPE_META[a.type];
          return (
            <motion.div
              key={a.id}
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04, type: 'spring', stiffness: 320, damping: 28 }}
              className={cn(
                'surface-card p-5',
                a.severity === 'high' && 'border-2 border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]',
                a.severity === 'medium' && 'border-2 border-[color-mix(in_oklch,var(--warning)_30%,transparent)]'
              )}
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div
                    className="size-10 rounded-2xl grid place-items-center text-white shrink-0"
                    style={{ background: meta.color }}
                  >
                    <meta.icon className="size-5" />
                  </div>
                  <div>
                    <div className="font-semibold">{meta.label}</div>
                    <div className="text-xs text-[var(--muted-foreground)]">
                      {a.customer} · {formatDateTime(a.detectedAt, locale)}
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-2xl">{a.flag}</span>
                  <Badge
                    variant="outline"
                    className={cn(
                      'rounded-full text-[10px] uppercase',
                      a.severity === 'high' && 'text-[var(--destructive)] border-[color-mix(in_oklch,var(--destructive)_30%,transparent)]',
                      a.severity === 'medium' && 'text-[var(--warning)] border-[color-mix(in_oklch,var(--warning)_30%,transparent)]',
                      a.severity === 'low' && 'text-[var(--muted-foreground)]'
                    )}
                  >
                    {a.severity}
                  </Badge>
                </div>
              </div>

              {/* Details */}
              <div className="rounded-2xl bg-[var(--muted)]/50 p-3 space-y-1.5 mb-3">
                {Object.entries(a.details).map(([k, v]) => (
                  <div key={k} className="flex items-start gap-2 text-xs">
                    <span className="text-[var(--muted-foreground)] min-w-[120px] shrink-0">{k}</span>
                    <span className="font-mono break-all">{v}</span>
                  </div>
                ))}
              </div>

              {/* Action */}
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
                <div className="text-xs">
                  <span className="text-[var(--muted-foreground)]">Recommended: </span>
                  <span className="font-medium">{a.action}</span>
                </div>
                <Button
                  size="sm"
                  variant={a.severity === 'high' ? 'destructive' : 'outline'}
                  className="rounded-full gap-2"
                  onClick={() => toast.success('Action taken (demo)', { description: a.action })}
                >
                  Take action
                </Button>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function SummaryTile({
  label,
  value,
  color,
  icon: Icon,
}: {
  label: string;
  value: number;
  color: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="surface-card p-4 flex items-center gap-3">
      <div
        className="size-10 rounded-2xl grid place-items-center"
        style={{ background: `color-mix(in oklch, ${color} 14%, transparent)`, color }}
      >
        <Icon className="size-5" />
      </div>
      <div>
        <div className="num-display text-2xl leading-none">{value}</div>
        <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider">{label}</div>
      </div>
    </div>
  );
}

// Local import to avoid an extra named export from lucide-react at the top.
import { AlertTriangle } from 'lucide-react';
