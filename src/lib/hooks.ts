'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiClientError } from './api-client';

/**
 * TanStack Query hooks — the real data layer linking frontend to backend.
 *
 * Per master spec §6: "TanStack Query v5" for server state.
 * Per §5: "Everything goes through the NestJS API."
 *
 * These hooks replace direct imports of @/lib/mock-data in components.
 * Each hook calls the real API endpoint and manages:
 *   - Loading state (shows skeletons)
 *   - Error state (shows error toast)
 *   - Cache + invalidation (mutations auto-refetch)
 *   - Retry logic (exponential backoff)
 */

// ── Licenses ───────────────────────────────────────────────────────────

export function useLicenses(params?: { status?: string; policy?: string; q?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: ['licenses', params],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
      if (params?.policy && params.policy !== 'ALL') qs.set('policy', params.policy);
      if (params?.q) qs.set('q', params.q);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const res = await fetch(`/api/v1/licenses?${qs}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch licenses: ${res.status}`, res.status);
      return res.json();
    },
    staleTime: 30_000,
  });
}

// ── Machines ───────────────────────────────────────────────────────────

export function useMachines(params?: { lockState?: string; q?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: ['machines', params],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.lockState && params.lockState !== 'ALL') qs.set('lockState', params.lockState);
      if (params?.q) qs.set('q', params.q);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const res = await fetch(`/api/v1/machines?${qs}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch machines: ${res.status}`, res.status);
      return res.json();
    },
    staleTime: 30_000,
  });
}

// ── Customers ──────────────────────────────────────────────────────────

export function useCustomers(params?: { q?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: ['customers', params],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set('q', params.q);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const res = await fetch(`/api/v1/customers?${qs}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch customers: ${res.status}`, res.status);
      return res.json();
    },
    staleTime: 30_000,
  });
}

// ── Audit Log ──────────────────────────────────────────────────────────

export function useAuditLogs(params?: { actor?: string; action?: string; q?: string; from?: string; to?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: ['audit', params],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.actor && params.actor !== 'ALL') qs.set('actor', params.actor);
      if (params?.action && params.action !== 'ALL') qs.set('action', params.action);
      if (params?.q) qs.set('q', params.q);
      if (params?.from) qs.set('from', params.from);
      if (params?.to) qs.set('to', params.to);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const res = await fetch(`/api/v1/audit?${qs}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch audit logs: ${res.status}`, res.status);
      return res.json();
    },
    staleTime: 30_000,
  });
}

// ── Overview ───────────────────────────────────────────────────────────

export function useOverview() {
  return useQuery({
    queryKey: ['overview'],
    queryFn: async () => {
      const res = await fetch('/api/v1/overview');
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch overview: ${res.status}`, res.status);
      const json = await res.json();
      return json.data;
    },
    staleTime: 30_000,
  });
}

// ── Support Tickets ────────────────────────────────────────────────────

export function useSupportTickets(params?: { status?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: ['support-tickets', params],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.status) qs.set('status', params.status);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const res = await fetch(`/api/v1/support/tickets?${qs}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch tickets: ${res.status}`, res.status);
      return res.json();
    },
    staleTime: 30_000,
  });
}

// ── Wallet ─────────────────────────────────────────────────────────────

export function useWalletBalance() {
  return useQuery({
    queryKey: ['wallet', 'balance'],
    queryFn: async () => {
      const res = await fetch('/api/v1/wallet/balance');
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch wallet balance: ${res.status}`, res.status);
      const json = await res.json();
      return json.data;
    },
    staleTime: 30_000,
  });
}

export function useWalletTransactions(params?: { customerId?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: ['wallet', 'transactions', params],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.customerId) qs.set('customerId', params.customerId);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const res = await fetch(`/api/v1/wallet/transactions?${qs}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch transactions: ${res.status}`, res.status);
      return res.json();
    },
    staleTime: 30_000,
  });
}

// ── Products + Policies ────────────────────────────────────────────────

export function useProducts() {
  return useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const res = await fetch('/api/v1/products');
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch products: ${res.status}`, res.status);
      return res.json();
    },
    staleTime: 60_000,
  });
}

export function usePolicies() {
  return useQuery({
    queryKey: ['policies'],
    queryFn: async () => {
      const res = await fetch('/api/v1/policies');
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch policies: ${res.status}`, res.status);
      return res.json();
    },
    staleTime: 60_000,
  });
}

export function useActivateLicense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { licenseKey: string; fingerprint: string; machineName: string; os: string; appVersion: string }) => {
      return api.activate(body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['licenses'] });
      qc.invalidateQueries({ queryKey: ['machines'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
    },
  });
}

export function useDeactivateLicense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (fingerprint: string) => {
      return api.deactivate({ fingerprint });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['licenses'] });
      qc.invalidateQueries({ queryKey: ['machines'] });
    },
  });
}

export function useValidateLicense() {
  return useMutation({
    mutationFn: async (body: { licenseKey: string; fingerprint: string }) => {
      const res = await fetch('/api/v1/validate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new ApiClientError('VALIDATE_ERROR', `Validation failed: ${res.status}`, res.status);
      return res.json();
    },
  });
}

// ── Machines ───────────────────────────────────────────────────────────

export function useMachineCommands() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { machineId: string; type: 'LOCK' | 'UNLOCK' | 'WIPE_LICENSE' | 'FORCE_HEARTBEAT'; reason: string }) => {
      return api.issueCommand(params.machineId, { type: params.type, reason: params.reason });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['machines'] });
      qc.invalidateQueries({ queryKey: ['audit'] });
    },
  });
}

// ── Revenue Intelligence ───────────────────────────────────────────────

export function useRevenueSummary() {
  return useQuery({
    queryKey: ['revenue', 'summary'],
    queryFn: async () => {
      const res = await fetch('/api/v1/revenue/summary');
      if (!res.ok) throw new Error('Failed to fetch revenue summary');
      const json = await res.json();
      return json.data;
    },
    staleTime: 60_000,
  });
}

export function useRevenueWaterfall() {
  return useQuery({
    queryKey: ['revenue', 'waterfall'],
    queryFn: async () => {
      const res = await fetch('/api/v1/revenue/waterfall');
      if (!res.ok) throw new Error('Failed to fetch waterfall');
      const json = await res.json();
      return json.data.breakdown;
    },
    staleTime: 60_000,
  });
}

export function useNrr() {
  return useQuery({
    queryKey: ['revenue', 'nrr'],
    queryFn: async () => {
      const res = await fetch('/api/v1/revenue/nrr');
      if (!res.ok) throw new Error('Failed to fetch NRR');
      const json = await res.json();
      return json.data;
    },
    staleTime: 60_000,
  });
}

export function useCohorts() {
  return useQuery({
    queryKey: ['revenue', 'cohorts'],
    queryFn: async () => {
      const res = await fetch('/api/v1/revenue/cohorts');
      if (!res.ok) throw new Error('Failed to fetch cohorts');
      const json = await res.json();
      return json.data.cohorts;
    },
    staleTime: 60_000,
  });
}

export function useRevenueSegments(dimension: 'plan' | 'product' | 'geography') {
  return useQuery({
    queryKey: ['revenue', 'segments', dimension],
    queryFn: async () => {
      const res = await fetch(`/api/v1/revenue/segments?dimension=${dimension}`);
      if (!res.ok) throw new Error('Failed to fetch segments');
      const json = await res.json();
      return json.data.segments;
    },
    staleTime: 60_000,
  });
}

// ── Customer Intelligence ──────────────────────────────────────────────

export function useHealthScores() {
  return useQuery({
    queryKey: ['health-scores'],
    queryFn: async () => {
      const res = await fetch('/api/v1/revenue/health');
      if (!res.ok) throw new Error('Failed to fetch health scores');
      const json = await res.json();
      return json.data.scores;
    },
    staleTime: 60_000,
  });
}

export function useChurnPredictions() {
  return useQuery({
    queryKey: ['churn-predictions'],
    queryFn: async () => {
      const res = await fetch('/api/v1/revenue/churn');
      if (!res.ok) throw new Error('Failed to fetch churn predictions');
      const json = await res.json();
      return json.data.predictions;
    },
    staleTime: 60_000,
  });
}

// ── Entitlements ───────────────────────────────────────────────────────

export function useEntitlements(customerId: string | null) {
  return useQuery({
    queryKey: ['entitlements', customerId],
    queryFn: async () => {
      if (!customerId) return null;
      const res = await fetch(`/api/v1/entitlements/evaluate?customerId=${customerId}`);
      if (!res.ok) throw new Error('Failed to fetch entitlements');
      const json = await res.json();
      return json.data.evaluations;
    },
    enabled: !!customerId,
    staleTime: 30_000,
  });
}

export function useUsageReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (events: Array<{ id: string; customerId: string; feature: string; quantity: number; timestamp: string }>) => {
      const res = await fetch('/api/v1/usage/report', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
        body: JSON.stringify({ events }),
      });
      if (!res.ok) throw new Error('Failed to report usage');
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['usage'] });
    },
  });
}

export function useCurrentUsage(customerId?: string) {
  return useQuery({
    queryKey: ['usage', 'current', customerId],
    queryFn: async () => {
      if (!customerId) return null;
      const res = await fetch(`/api/v1/usage/current?customerId=${customerId}`);
      if (!res.ok) throw new Error('Failed to fetch usage');
      const json = await res.json();
      return json.data;
    },
    enabled: !!customerId,
    staleTime: 15_000,
  });
}

// ── Audit ──────────────────────────────────────────────────────────────

export function useAuditLogIntegrity() {
  return useQuery({
    queryKey: ['audit', 'integrity'],
    queryFn: async () => {
      const res = await fetch('/api/v1/audit/verify');
      if (!res.ok) throw new Error('Failed to verify audit log');
      const json = await res.json();
      return json.data;
    },
    staleTime: 300_000, // 5 min — this is a verification check, not real-time
  });
}

// ── Anomaly Detection ──────────────────────────────────────────────────

export function useAnomalies() {
  return useQuery({
    queryKey: ['anomalies'],
    queryFn: async () => {
      const res = await fetch('/api/v1/anomaly');
      if (!res.ok) throw new Error('Failed to fetch anomalies');
      const json = await res.json();
      return json.data;
    },
    staleTime: 30_000,
  });
}

// ── AI Optimization ────────────────────────────────────────────────────

export function useOptimizationRecommendations() {
  return useQuery({
    queryKey: ['optimization'],
    queryFn: async () => {
      const res = await fetch('/api/v1/optimization');
      if (!res.ok) throw new Error('Failed to fetch recommendations');
      const json = await res.json();
      return json.data;
    },
    staleTime: 60_000,
  });
}

// ── SDK Version ────────────────────────────────────────────────────────

export function useSdkVersion() {
  return useQuery({
    queryKey: ['sdk', 'version'],
    queryFn: async () => {
      const res = await fetch('/api/v1/sdk/version');
      if (!res.ok) throw new Error('Failed to fetch SDK version');
      const json = await res.json();
      return json.data;
    },
    staleTime: 600_000, // 10 min — version doesn't change often
  });
}

// ── License Key Rotation ───────────────────────────────────────────────

export function useRotateLicenseKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { licenseId: string; sunsetDays: number; reason: string }) => {
      const res = await fetch('/api/v1/licenses/rotate', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
        body: JSON.stringify(params),
      });
      if (!res.ok) throw new Error('Failed to rotate key');
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['licenses'] });
    },
  });
}

// ── Privacy Vault ──────────────────────────────────────────────────────

export function useTokenizePii() {
  return useMutation({
    mutationFn: async (params: { value: string; type: 'email' | 'name' | 'ip' | 'phone' }) => {
      const res = await fetch('/api/v1/privacy?action=tokenize', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (!res.ok) throw new Error('Failed to tokenize');
      return res.json();
    },
  });
}

// ── Health check ───────────────────────────────────────────────────────

export function useHealthCheck() {
  return useQuery({
    queryKey: ['health'],
    queryFn: async () => {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error('Health check failed');
      const json = await res.json();
      return json.data;
    },
    staleTime: 10_000,
    retry: 1,
  });
}
