'use client';

import { cn } from '@/lib/utils';
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  PauseCircle,
  Ban,
  Lock,
  Unlock,
  Eraser,
  Bell,
} from 'lucide-react';
import {
  type LicenseStatus,
  type MachineLockState,
  type CommandStatus,
  type TicketStatus,
  type TransactionStatus,
  type TicketPriority,
} from '@/lib/mock-data';

type Variant = 'default' | 'success' | 'warning' | 'destructive' | 'info' | 'muted';

const VARIANT_CLASSES: Record<Variant, string> = {
  default: 'bg-[var(--accent)] text-[var(--accent-foreground)]',
  success: 'bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)]',
  warning: 'bg-[color-mix(in_oklch,var(--warning)_16%,transparent)] text-[var(--warning)]',
  destructive: 'bg-[color-mix(in_oklch,var(--destructive)_14%,transparent)] text-[var(--destructive)]',
  info: 'bg-[color-mix(in_oklch,var(--info)_14%,transparent)] text-[var(--info)]',
  muted: 'bg-[color-mix(in_oklch,var(--muted-foreground)_14%,transparent)] text-[var(--muted-foreground)]',
};

export function StatusPill({
  variant,
  children,
  icon: Icon,
  className,
}: {
  variant: Variant;
  children: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium tnum',
        VARIANT_CLASSES[variant],
        className
      )}
    >
      {Icon && <Icon className="size-3.5" />}
      {children}
    </span>
  );
}

// ---- License status ----
export function LicenseStatusBadge({ status }: { status: LicenseStatus }) {
  switch (status) {
    case 'ACTIVE':
      return <StatusPill variant="success" icon={CheckCircle2}>{status}</StatusPill>;
    case 'TRIAL':
      return <StatusPill variant="info" icon={Clock}>{status}</StatusPill>;
    case 'PENDING':
      return <StatusPill variant="muted" icon={Clock}>{status}</StatusPill>;
    case 'EXPIRED':
      return <StatusPill variant="muted" icon={XCircle}>{status}</StatusPill>;
    case 'SUSPENDED':
      return <StatusPill variant="warning" icon={PauseCircle}>{status}</StatusPill>;
    case 'REVOKED':
      return <StatusPill variant="destructive" icon={XCircle}>{status}</StatusPill>;
    case 'BANNED':
      return <StatusPill variant="destructive" icon={Ban}>{status}</StatusPill>;
    default:
      return <StatusPill variant="muted">{status}</StatusPill>;
  }
}

// ---- Machine lock state ----
export function MachineLockBadge({ state }: { state: MachineLockState }) {
  switch (state) {
    case 'NORMAL':
      return <StatusPill variant="success" icon={ShieldCheck}>{state}</StatusPill>;
    case 'WARNED':
      return <StatusPill variant="warning" icon={AlertTriangle}>{state}</StatusPill>;
    case 'LOCKED':
      return <StatusPill variant="warning" icon={Lock}>{state}</StatusPill>;
    case 'WIPED':
      return <StatusPill variant="destructive" icon={Eraser}>{state}</StatusPill>;
    default:
      return <StatusPill variant="muted">{state}</StatusPill>;
  }
}

// ---- Command status ----
export function CommandStatusBadge({ status }: { status: CommandStatus }) {
  switch (status) {
    case 'PENDING':
      return <StatusPill variant="warning" icon={Clock}>{status}</StatusPill>;
    case 'DELIVERED':
      return <StatusPill variant="info" icon={Bell}>{status}</StatusPill>;
    case 'ACKNOWLEDGED':
      return <StatusPill variant="success" icon={CheckCircle2}>{status}</StatusPill>;
    case 'FAILED':
      return <StatusPill variant="destructive" icon={XCircle}>{status}</StatusPill>;
    default:
      return <StatusPill variant="muted">{status}</StatusPill>;
  }
}

// ---- Transaction status ----
export function TransactionStatusBadge({ status }: { status: TransactionStatus }) {
  switch (status) {
    case 'CONFIRMED':
      return <StatusPill variant="success" icon={CheckCircle2}>{status}</StatusPill>;
    case 'PENDING':
      return <StatusPill variant="warning" icon={Clock}>{status}</StatusPill>;
    case 'FAILED':
      return <StatusPill variant="destructive" icon={XCircle}>{status}</StatusPill>;
    case 'EXPIRED':
      return <StatusPill variant="muted" icon={XCircle}>{status}</StatusPill>;
    default:
      return <StatusPill variant="muted">{status}</StatusPill>;
  }
}

// ---- Ticket status ----
export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  switch (status) {
    case 'OPEN':
      return <StatusPill variant="info" icon={Bell}>{status}</StatusPill>;
    case 'ESCALATED':
      return <StatusPill variant="destructive" icon={AlertTriangle}>{status}</StatusPill>;
    case 'RESOLVED':
      return <StatusPill variant="success" icon={CheckCircle2}>{status}</StatusPill>;
    default:
      return <StatusPill variant="muted">{status}</StatusPill>;
  }
}

export function TicketPriorityBadge({ priority }: { priority: TicketPriority }) {
  switch (priority) {
    case 'URGENT':
      return <StatusPill variant="destructive">{priority}</StatusPill>;
    case 'HIGH':
      return <StatusPill variant="warning">{priority}</StatusPill>;
    case 'NORMAL':
      return <StatusPill variant="info">{priority}</StatusPill>;
    case 'LOW':
      return <StatusPill variant="muted">{priority}</StatusPill>;
    default:
      return <StatusPill variant="muted">{priority}</StatusPill>;
  }
}

// ---- Lock/Wipe command type icon ----
export function CommandTypeIcon({ type }: { type: 'LOCK' | 'UNLOCK' | 'WIPE_LICENSE' | 'FORCE_HEARTBEAT' }) {
  switch (type) {
    case 'LOCK':
      return <Lock className="size-4 text-[var(--warning)]" />;
    case 'UNLOCK':
      return <Unlock className="size-4 text-[var(--success)]" />;
    case 'WIPE_LICENSE':
      return <Eraser className="size-4 text-[var(--destructive)]" />;
    case 'FORCE_HEARTBEAT':
      return <Bell className="size-4 text-[var(--info)]" />;
  }
}
