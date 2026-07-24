'use client';

import { QueryClient, QueryClientProvider, QueryCache, MutationCache } from '@tanstack/react-query';
import { useState, type ReactNode, useCallback } from 'react';
import { toast } from 'sonner';

/**
 * TanStack Query global provider with production-grade error handling.
 *
 * Per master spec §6: "TanStack Query v5 for server state."
 *
 * Global error handling:
 *   - Network errors → toast.error("Network error — check your connection")
 *   - 401 → handled by authedFetch (auto-refresh or redirect)
 *   - 403 → toast.error("Permission denied")
 *   - 404 → toast.error("Not found")
 *   - 429 → toast.error("Rate limited — slow down")
 *   - 500 → toast.error("Server error — our team has been notified")
 *   - Other → toast.error with the error message
 *
 * Mutation errors show toasts by default (can be suppressed per-mutation
 * by passing `meta: { suppressToast: true }`).
 */

interface AppError {
  code: string;
  message: string;
  status?: number;
  requestId?: string;
}

function parseError(error: unknown): AppError {
  if (error instanceof Error) {
    // Check if it's our ApiClientError
    const anyErr = error as any;
    if (anyErr.code) {
      return { code: anyErr.code, message: anyErr.message, status: anyErr.status, requestId: anyErr.requestId };
    }
    return { code: 'UNKNOWN', message: error.message };
  }
  return { code: 'UNKNOWN', message: 'An unexpected error occurred' };
}

function shouldShowToast(error: unknown, meta?: any): boolean {
  if (meta?.suppressToast) return false;
  const appError = parseError(error);
  // Don't toast 401 — authedFetch handles it
  if (appError.status === 401) return false;
  return true;
}

function getToastMessage(error: unknown): { title: string; description?: string } {
  const appError = parseError(error);

  switch (appError.status) {
    case 403:
      return { title: 'Permission denied', description: 'You do not have the required role or scope for this action.' };
    case 404:
      return { title: 'Not found', description: 'The requested resource was not found.' };
    case 409:
      return { title: 'Conflict', description: appError.message };
    case 422:
      return { title: 'Validation error', description: appError.message };
    case 429:
      return { title: 'Rate limited', description: 'Too many requests. Please slow down.' };
    case 500:
      return { title: 'Server error', description: 'Our team has been notified. Please try again later.' };
    case 503:
      return { title: 'Service unavailable', description: 'A dependency is temporarily unavailable.' };
    default:
      if (appError.code === 'FETCH_ERROR') {
        return { title: 'Network error', description: 'Check your connection and try again.' };
      }
      return { title: appError.message || 'Something went wrong' };
  }
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => {
    const queryCache: QueryCache = new QueryCache({
      onError: (error, query) => {
        if (!shouldShowToast(error, query.meta)) return;
        const { title, description } = getToastMessage(error);
        toast.error(title, { description, duration: 5000 });
      },
    });

    const mutationCache: MutationCache = new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (!shouldShowToast(error, mutation.meta)) return;
        const { title, description } = getToastMessage(error);
        toast.error(title, { description, duration: 5000 });
      },
      onSuccess: (_data, _variables, _context, mutation) => {
        // Show success toast for mutations with meta.successMessage
        if (mutation.meta?.successMessage) {
          toast.success(mutation.meta.successMessage as string);
        }
      },
    });

    return new QueryClient({
      queryCache,
      mutationCache,
      defaultOptions: {
        queries: {
          staleTime: 30_000,
          refetchOnWindowFocus: false,
          retry: (failureCount, error) => {
            // Don't retry 4xx errors (client errors — retrying won't help)
            const appError = parseError(error);
            if (appError.status && appError.status >= 400 && appError.status < 500) return false;
            // Retry once for network/server errors
            return failureCount < 1;
          },
          retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10_000),
        },
        mutations: {
          retry: false, // mutations are not retried by default
        },
      },
    });
  });

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/**
 * Hook to create mutation meta with success message.
 * Usage:
 *   const mutation = useMutation({
 *     mutationFn: ...,
 *     meta: { successMessage: 'License issued' },
 *   });
 */
export function useMutationMeta(successMessage?: string, suppressToast = false) {
  return useCallback(() => ({
    successMessage,
    suppressToast,
  }), [successMessage, suppressToast]);
}
