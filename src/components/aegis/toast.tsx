'use client';

import { toast } from 'sonner';
import { Undo2, CheckCircle2, XCircle, AlertTriangle, Info, Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * Enhanced toast system — action toasts with undo, auto-dismiss progress,
 * stacked notifications, and proper severity colors.
 *
 * Per master spec §6.1: "Subtle Framer Motion transitions (hover, focus,
 * page transitions)" — sonner handles the motion; we add the action layer.
 *
 * Key patterns:
 *   - `toastSuccess` — green check, auto-dismiss 4s
 *   - `toastError`   — red x, persists 6s, optional action
 *   - `toastWarning` — orange triangle, persists 5s
 *   - `toastInfo`    — blue i, auto-dismiss 4s
 *   - `toastAction`  — any toast with an action button (e.g., Undo)
 *   - `toastWithUndo` — fires action + shows Undo for 6s; if Undo clicked
 *                       within window, calls the rollback callback
 *   - `toastLoading` — spinner toast that resolves/rejects to success/error
 *   - `toastPromise` — wraps a Promise<T> with loading → success/error
 */

type ToastOptions = {
  description?: string;
  duration?: number;
  action?: { label: string; onClick: () => void };
  cancel?: { label: string; onClick: () => void };
};

const SUCCESS_ICONS = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

function richToast(
  severity: keyof typeof SUCCESS_ICONS,
  message: string,
  opts?: ToastOptions,
) {
  const Icon = SUCCESS_ICONS[severity];
  const duration = opts?.duration ?? (severity === 'error' ? 6000 : 4000);
  return toast[severity](message, {
    description: opts?.description,
    duration,
    icon: <Icon className="size-4" />,
    action: opts?.action
      ? { label: opts.action.label, onClick: opts.action.onClick }
      : undefined,
    cancel: opts?.cancel
      ? { label: opts.cancel.label, onClick: opts.cancel.onClick }
      : undefined,
    // richColors is enabled globally on the Toaster — sonner picks the
    // right bg/border/text per severity.
  });
}

export function toastSuccess(message: string, opts?: ToastOptions) {
  return richToast('success', message, opts);
}

export function toastError(message: string, opts?: ToastOptions) {
  return richToast('error', message, opts);
}

export function toastWarning(message: string, opts?: ToastOptions) {
  return richToast('warning', message, opts);
}

export function toastInfo(message: string, opts?: ToastOptions) {
  return richToast('info', message, opts);
}

/**
 * Fire an action with undo. If the user clicks "Undo" within the window,
 * the rollback is called. This is the critical pattern for pro UX — most
 * destructive actions in a real admin tool should be undoable for ~6s.
 *
 * Example:
 *   toastWithUndo({
 *     message: 'License revoked',
 *     description: 'AEGIS-7K2P-9XQR-4M1T-VBWZ',
 *     onUndo: () => { restoreLicense(id); },
 *   });
 */
export function toastWithUndo({
  message,
  description,
  onUndo,
  duration = 6000,
}: {
  message: string;
  description?: string;
  onUndo: () => void;
  duration?: number;
}) {
  return toastSuccess(message, {
    description,
    duration,
    action: { label: 'Undo', onClick: onUndo },
  });
}

/**
 * Loading toast that resolves or rejects. The spinner swaps to a
 * check or X automatically.
 */
export function toastPromise<T>(
  promise: Promise<T>,
  opts: {
    loading: string;
    success: string | ((data: T) => string);
    error: string | ((err: unknown) => string);
  },
) {
  return toast.promise(promise, {
    loading: opts.loading,
    success: opts.success,
    error: opts.error,
  });
}

/**
 * Inline confirmation toast — instead of a modal, asks the user to confirm
 * a destructive action via a toast with two buttons. Faster than a modal
 * for low-stakes confirms (e.g., "Deactivate machine? [Confirm] [Cancel]").
 */
export function toastConfirm({
  message,
  description,
  onConfirm,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  duration = 8000,
}: {
  message: string;
  description?: string;
  onConfirm: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  duration?: number;
}) {
  return toastWarning(message, {
    description,
    duration,
    action: { label: confirmLabel, onClick: onConfirm },
    cancel: { label: cancelLabel, onClick: () => {} },
  });
}

/** Manual loading toast — for cases where you don't have a Promise handy. */
export function toastLoading(message: string, description?: string) {
  return toast.loading(message, {
    description,
    icon: <Loader2 className="size-4 animate-spin" />,
  });
}

export function dismissToast(id: string | number) {
  toast.dismiss(id);
}

// Re-export for components that want the raw sonner API.
export { toast };
export type { ReactNode };
