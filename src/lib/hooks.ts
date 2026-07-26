'use client';
import { authedFetch } from './auth-fetch';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiClientError } from './api-client';
import { toast } from 'sonner';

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
      const res = await authedFetch(`/api/v1/licenses?${qs}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch licenses: ${res.status}`, res.status);
      const json = await res.json();
      return { items: json.data?.licenses ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: params?.limit ?? 20 } };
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
      const res = await authedFetch(`/api/v1/machines?${qs}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch machines: ${res.status}`, res.status);
      const json = await res.json();
      return { items: json.data?.machines ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 20 } };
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
      const res = await authedFetch(`/api/v1/customers?${qs}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch customers: ${res.status}`, res.status);
      const json = await res.json();
      return { items: json.data?.customers ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 20 } };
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
      const res = await authedFetch(`/api/v1/audit?${qs}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch audit logs: ${res.status}`, res.status);
      const json = await res.json();
      return { items: json.data?.logs ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 50 } };
    },
    staleTime: 30_000,
  });
}

// ── Overview ───────────────────────────────────────────────────────────

export function useOverview() {
  return useQuery({
    queryKey: ['overview'],
    queryFn: async () => {
      const res = await authedFetch('/api/v1/overview');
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
      const res = await authedFetch(`/api/v1/support/tickets?${qs}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch tickets: ${res.status}`, res.status);
      const json = await res.json();
      return { items: json.data?.tickets ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 50 } };
    },
    staleTime: 30_000,
  });
}

// ── Wallet ─────────────────────────────────────────────────────────────

export function useWalletBalance() {
  return useQuery({
    queryKey: ['wallet', 'balance'],
    queryFn: async () => {
      const res = await authedFetch('/api/v1/wallet/balance');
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
      const res = await authedFetch(`/api/v1/wallet/transactions?${qs}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch transactions: ${res.status}`, res.status);
      const json = await res.json();
      return { items: json.data?.transactions ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 50 } };
    },
    staleTime: 30_000,
  });
}

// ── Products + Policies ────────────────────────────────────────────────

export function useProducts() {
  return useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const res = await authedFetch('/api/v1/products');
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch products: ${res.status}`, res.status);
      const json = await res.json();
      return { items: json.data?.products ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 50 } };
    },
    staleTime: 60_000,
  });
}

export function usePolicies() {
  return useQuery({
    queryKey: ['policies'],
    queryFn: async () => {
      const res = await authedFetch('/api/v1/policies');
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch policies: ${res.status}`, res.status);
      const json = await res.json();
      return { items: json.data?.policies ?? [], meta: json.meta ?? { total: 0, page: 1, pageSize: 50 } };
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
      const res = await authedFetch('/api/v1/validate', {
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
      const res = await authedFetch('/api/v1/revenue/summary');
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
      const res = await authedFetch('/api/v1/revenue/waterfall');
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
      const res = await authedFetch('/api/v1/revenue/nrr');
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
      const res = await authedFetch('/api/v1/revenue/cohorts');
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
      const res = await authedFetch(`/api/v1/revenue/segments?dimension=${dimension}`);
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
      const res = await authedFetch('/api/v1/revenue/health');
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
      const res = await authedFetch('/api/v1/revenue/churn');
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
      const res = await authedFetch(`/api/v1/entitlements/evaluate?customerId=${customerId}`);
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
      const res = await authedFetch('/api/v1/usage/report', {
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
      const res = await authedFetch(`/api/v1/usage/current?customerId=${customerId}`);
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
      const res = await authedFetch('/api/v1/audit/verify');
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
      const res = await authedFetch('/api/v1/anomaly');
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
      const res = await authedFetch('/api/v1/optimization');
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
      const res = await authedFetch('/api/v1/sdk/version');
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
      const res = await authedFetch('/api/v1/licenses/rotate', {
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
      const res = await authedFetch('/api/v1/privacy?action=tokenize', {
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
      const res = await authedFetch('/api/health');
      if (!res.ok) throw new Error('Health check failed');
      const json = await res.json();
      return json.data;
    },
    staleTime: 10_000,
    retry: 1,
  });
}

// ── API Keys ───────────────────────────────────────────────────────────

export function useApiKeys() {
  return useQuery({
    queryKey: ['api-keys'],
    queryFn: async () => {
      const res = await authedFetch('/api/v1/api-keys');
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch API keys: ${res.status}`, res.status);
      const json = await res.json();
      return json.data.apiKeys;
    },
    staleTime: 60_000,
  });
}

export function useCreateApiKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; scopes: string[] }) => {
      const res = await authedFetch('/api/v1/api-keys', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new ApiClientError('MUTATE_ERROR', `Failed to create API key: ${res.status}`, res.status);
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['api-keys'] }),
  });
}

// ── Webhooks ───────────────────────────────────────────────────────────

export function useWebhooks() {
  return useQuery({
    queryKey: ['webhooks'],
    queryFn: async () => {
      const res = await authedFetch('/api/v1/webhooks');
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to fetch webhooks: ${res.status}`, res.status);
      const json = await res.json();
      return json.data.webhooks;
    },
    staleTime: 60_000,
  });
}

export function useCreateWebhook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { url: string; events: string[] }) => {
      const res = await authedFetch('/api/v1/webhooks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new ApiClientError('MUTATE_ERROR', `Failed to create webhook: ${res.status}`, res.status);
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['webhooks'] }),
  });
}

// ── Issue License (mutation) ───────────────────────────────────────────

export function useIssueLicense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { productId: string; policyId: string; customerId: string; metadata?: Record<string, unknown> }) => {
      const res = await authedFetch('/api/v1/licenses', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new ApiClientError('MUTATE_ERROR', `Failed to issue license: ${res.status}`, res.status);
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['licenses'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
      qc.invalidateQueries({ queryKey: ['audit'] });
    },
  });
}

// ── Lock / Wipe machine (mutation) ─────────────────────────────────────

export function useLockWipeMachine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { machineId: string; type: 'LOCK' | 'UNLOCK' | 'WIPE_LICENSE' | 'FORCE_HEARTBEAT'; reason: string; requiresDualControl?: boolean }) => {
      const res = await authedFetch(`/api/v1/admin/machines/${input.machineId}/commands`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: input.type, reason: input.reason, requiresDualControl: input.requiresDualControl }),
      });
      if (!res.ok) throw new ApiClientError('MUTATE_ERROR', `Failed to issue command: ${res.status}`, res.status);
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['machines'] });
      qc.invalidateQueries({ queryKey: ['audit'] });
    },
  });
}

// ── Support auto-respond (mutation) ────────────────────────────────────

export function useSupportAutoRespond() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { ticketId?: string }) => {
      const res = await authedFetch('/api/v1/support/auto-respond', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new ApiClientError('MUTATE_ERROR', `Failed to auto-respond: ${res.status}`, res.status);
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['support-tickets'] }),
  });
}

// ── Create Customer / Product / Policy (mutations) ─────────────────────

export function useCreateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { email: string; name?: string; plan?: string; locale?: string; country?: string; countryFlag?: string }) => {
      const res = await authedFetch('/api/v1/customers', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new ApiClientError('MUTATE_ERROR', `Failed to create customer: ${res.status}`, res.status);
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
    },
  });
}

export function useCreateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; slug: string }) => {
      const res = await authedFetch('/api/v1/products', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new ApiClientError('MUTATE_ERROR', `Failed to create product: ${res.status}`, res.status);
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['products'] }),
  });
}

export function useCreatePolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      productId: string; name: string; type: 'PERPETUAL' | 'SUBSCRIPTION' | 'TRIAL' | 'FLOATING';
      durationDays?: number | null; maxActivations?: number; gracePeriodDays?: number; heartbeatHours?: number;
      entitlements?: Record<string, unknown>;
    }) => {
      const res = await authedFetch('/api/v1/policies', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new ApiClientError('MUTATE_ERROR', `Failed to create policy: ${res.status}`, res.status);
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['policies'] }),
  });
}

// ── Update customer locale (mutation) ──────────────────────────────────

export function useUpdateCustomerLocale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { customerId: string; locale: 'en' | 'fr' | 'ar' | 'ru' | 'zh-Hans' }) => {
      const res = await authedFetch(`/api/v1/customers/${input.customerId}/locale`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ locale: input.locale }),
      });
      if (!res.ok) throw new ApiClientError('MUTATE_ERROR', `Failed to update locale: ${res.status}`, res.status);
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['customers'] }),
  });
}

// ── Wallet export (download CSV) ───────────────────────────────────────

export function useWalletExport() {
  return useMutation({
    mutationFn: async (customerId: string) => {
      const res = await authedFetch(`/api/v1/wallet/export?customerId=${encodeURIComponent(customerId)}`);
      if (!res.ok) throw new ApiClientError('FETCH_ERROR', `Failed to export wallet: ${res.status}`, res.status);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wallet-${customerId}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    },
  });
}

// ── Current org / user (static identity — single-tenant demo) ──────────
// These come from the seeded Organization + the logged-in User row.
// In multi-tenant production these would be derived from the BFF session.

export const CURRENT_ORG = {
  id: 'org_aegis_demo',
  name: 'Aegis Demo Org',
  slug: 'aegis-demo',
  plan: 'enterprise',
  createdAt: '2025-09-01T00:00:00Z',
};

export const CURRENT_USER = {
  id: 'usr_owner_001',
  email: 'owner@aegis-demo.io',
  name: 'Avery Chen',
  role: 'OWNER' as const,
  mfaEnabled: true,
  locale: 'en',
  passkeyEnrolled: true,
  totpEnrolled: true,
};

// ── Profile (self-service — works for both staff and customer sessions) ──

export interface ProfileResponse {
  actor: 'staff' | 'customer';
  user: {
    id: string;
    email: string;
    name: string | null;
    role: string;
    organizationId: string;
    customerId?: string | null;
    emailVerifiedAt: string | null;
    mfaEnabled: boolean;
    locale: string;
    createdAt: string;
    updatedAt: string;
  };
  customer?: {
    id: string;
    email: string;
    name: string | null;
    plan: string;
    locale: string;
    country: string | null;
    countryFlag: string | null;
    walletBalanceCents: number;
    emailVerifiedAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
  permissions: {
    canEditName: boolean;
    canEditEmail: boolean;
    canChangePassword: boolean;
    canEditEmailReason?: string;
  };
}

export function useProfile() {
  return useQuery<ProfileResponse>({
    queryKey: ['profile'],
    queryFn: async () => {
      const res = await authedFetch('/api/v1/profile');
      if (!res.ok) {
        throw new ApiClientError('FETCH_ERROR', `Failed to fetch profile: ${res.status}`, res.status);
      }
      const json = await res.json();
      return json.data as ProfileResponse;
    },
    staleTime: 10_000,
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { name?: string; email?: string }) => {
      const res = await authedFetch('/api/v1/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(vars),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new ApiClientError(
          json?.error?.code ?? 'UPDATE_FAILED',
          json?.error?.message ?? `Failed (${res.status})`,
          res.status,
        );
      }
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profile'] });
      toast.success('Profile updated');
    },
    onError: (err: ApiClientError) => {
      toast.error(err.message ?? 'Failed to update profile');
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: async (vars: { currentPassword: string; newPassword: string }) => {
      const res = await authedFetch('/api/v1/profile/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(vars),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new ApiClientError(
          json?.error?.code ?? 'PASSWORD_CHANGE_FAILED',
          json?.error?.message ?? `Failed (${res.status})`,
          res.status,
        );
      }
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => {
      toast.success('Password changed successfully');
    },
    onError: (err: ApiClientError) => {
      toast.error(err.message ?? 'Failed to change password');
    },
  });
}

// ── Owner → Customer email change (admin action on a customer) ─────────

export function useChangeCustomerEmail(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { email: string; reason?: string }) => {
      const res = await authedFetch(`/api/v1/admin/customers/${customerId}/email`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(vars),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new ApiClientError(
          json?.error?.code ?? 'EMAIL_CHANGE_FAILED',
          json?.error?.message ?? `Failed (${res.status})`,
          res.status,
        );
      }
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['customer', customerId] });
      toast.success('Customer email changed — re-verification required');
    },
    onError: (err: ApiClientError) => {
      toast.error(err.message ?? 'Failed to change customer email');
    },
  });
}

export function useInitiateCustomerPasswordReset(customerId: string) {
  return useMutation({
    mutationFn: async () => {
      const res = await authedFetch(`/api/v1/admin/customers/${customerId}/password-reset`, {
        method: 'POST',
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new ApiClientError(
          json?.error?.code ?? 'RESET_FAILED',
          json?.error?.message ?? `Failed (${res.status})`,
          res.status,
        );
      }
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => {
      toast.success('Password reset email sent to customer');
    },
    onError: (err: ApiClientError) => {
      toast.error(err.message ?? 'Failed to initiate reset');
    },
  });
}

// ── Audit log export (CSV / JSON / JSONL) ────────────────────────────────

export interface AuditExportParams {
  format?: 'csv' | 'json' | 'jsonl';
  from?: string; // ISO date
  to?: string;
  actor?: string;
  action?: string;
  targetType?: string;
}

export function useAuditExport() {
  return useMutation({
    mutationFn: async (params: AuditExportParams) => {
      const qs = new URLSearchParams();
      qs.set('format', params.format ?? 'csv');
      if (params.from) qs.set('from', params.from);
      if (params.to) qs.set('to', params.to);
      if (params.actor) qs.set('actor', params.actor);
      if (params.action) qs.set('action', params.action);
      if (params.targetType) qs.set('targetType', params.targetType);

      const res = await authedFetch(`/api/v1/audit/export?${qs}`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new ApiClientError(
          json?.error?.code ?? 'EXPORT_FAILED',
          json?.error?.message ?? `Failed (${res.status})`,
          res.status,
        );
      }
      // Trigger a browser download from the response blob.
      const blob = await res.blob();
      const format = params.format ?? 'csv';
      const ext = format === 'jsonl' ? 'ndjson' : format;
      const filename = `audit-${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      const rowCount = res.headers.get('X-Aegis-Export-Rows') ?? '?';
      return { rowCount, filename };
    },
    onSuccess: (data) => {
      toast.success(`Exported ${data.rowCount} rows`, {
        description: `Saved as ${data.filename}`,
      });
    },
    onError: (err: ApiClientError) => {
      toast.error(err.message ?? 'Failed to export audit log');
    },
  });
}

// ── Webhook delivery queue ──────────────────────────────────────────────

export interface WebhookDeliveryRow {
  id: string;
  endpointId: string;
  event: string;
  status: 'PENDING' | 'IN_FLIGHT' | 'DELIVERED' | 'RETRYING' | 'FAILED' | 'DEAD';
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string | null;
  lastResponseCode: number | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  deliveredAt: string | null;
}

export interface WebhookDeliveryStats {
  pending: number;
  inFlight: number;
  delivered: number;
  retrying: number;
  failed: number;
  dead: number;
  total: number;
}

export function useWebhookDeliveries(params?: { endpointId?: string; status?: string; limit?: number }) {
  return useQuery({
    queryKey: ['webhook-deliveries', params],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.endpointId) qs.set('endpointId', params.endpointId);
      if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
      if (params?.limit) qs.set('limit', String(params.limit));
      const res = await authedFetch(`/api/v1/webhooks/deliveries?${qs}`);
      if (!res.ok) {
        throw new ApiClientError('FETCH_ERROR', `Failed to fetch deliveries: ${res.status}`, res.status);
      }
      const json = await res.json();
      return {
        deliveries: json.data?.deliveries as WebhookDeliveryRow[],
        stats: json.data?.stats as WebhookDeliveryStats,
      };
    },
    refetchInterval: 10_000, // auto-refresh every 10s — queue is live
    staleTime: 5_000,
  });
}

export function useEnqueueWebhookDelivery() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { endpointId: string; event: string; payload: Record<string, unknown> }) => {
      const res = await authedFetch('/api/v1/webhooks/deliveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(vars),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new ApiClientError(
          json?.error?.code ?? 'ENQUEUE_FAILED',
          json?.error?.message ?? `Failed (${res.status})`,
          res.status,
        );
      }
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['webhook-deliveries'] });
      toast.success('Delivery enqueued');
    },
    onError: (err: ApiClientError) => {
      toast.error(err.message ?? 'Failed to enqueue delivery');
    },
  });
}

// ── Customer portal (server-scoped by session.customerId) ───────────────
// These hooks call dedicated /api/v1/portal/* endpoints. The server reads
// customerId from the JWT session — the client CANNOT request another
// customer's data. This is the security boundary.

export interface PortalDashboard {
  customer: {
    id: string;
    email: string;
    name: string | null;
    plan: string;
    locale: string;
    country: string | null;
    countryFlag: string | null;
    walletBalanceCents: number;
    emailVerifiedAt: string | null;
    createdAt: string;
  };
  wallet: { id: string | null; balanceCents: number; currency: string };
  licenses: Array<{
    id: string;
    key: string;
    status: string;
    issuedAt: string;
    expiresAt: string | null;
    productName: string;
    productSlug: string;
    machineCount: number;
    entitlements: Record<string, unknown> | null;
  }>;
  machines: Array<{
    id: string;
    name: string | null;
    os: string | null;
    appVersion: string | null;
    country: string | null;
    countryFlag: string | null;
    activatedAt: string;
    lastSeenAt: string;
    lockState: string;
    licenseKey: string;
  }>;
  transactions: Array<{
    id: string;
    type: string;
    amountCents: number;
    currency: string;
    provider: string;
    status: string;
    createdAt: string;
  }>;
  tickets: Array<{
    id: string;
    subject: string;
    status: string;
    priority: string;
    createdAt: string;
    updatedAt: string;
  }>;
}

export function usePortalDashboard() {
  return useQuery<PortalDashboard>({
    queryKey: ['portal-dashboard'],
    queryFn: async () => {
      const res = await authedFetch('/api/v1/portal/dashboard');
      if (!res.ok) {
        throw new ApiClientError('FETCH_ERROR', `Failed to load portal: ${res.status}`, res.status);
      }
      const json = await res.json();
      return json.data as PortalDashboard;
    },
    staleTime: 30_000,
  });
}

export function usePortalLicenses(params?: { status?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: ['portal-licenses', params],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const res = await authedFetch(`/api/v1/portal/licenses?${qs}`);
      if (!res.ok) {
        throw new ApiClientError('FETCH_ERROR', `Failed: ${res.status}`, res.status);
      }
      const json = await res.json();
      return {
        items: json.data?.licenses ?? [],
        meta: json.meta ?? { total: 0, page: 1, pageSize: params?.limit ?? 50 },
      };
    },
    staleTime: 30_000,
  });
}

export function usePortalMachines(params?: { lockState?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: ['portal-machines', params],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.lockState && params.lockState !== 'ALL') qs.set('lockState', params.lockState);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const res = await authedFetch(`/api/v1/portal/machines?${qs}`);
      if (!res.ok) {
        throw new ApiClientError('FETCH_ERROR', `Failed: ${res.status}`, res.status);
      }
      const json = await res.json();
      return {
        items: json.data?.machines ?? [],
        meta: json.meta ?? { total: 0, page: 1, pageSize: params?.limit ?? 50 },
      };
    },
    staleTime: 30_000,
  });
}

export function usePortalWalletTransactions(params?: { type?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: ['portal-wallet', params],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.type && params.type !== 'ALL') qs.set('type', params.type);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const res = await authedFetch(`/api/v1/portal/wallet/transactions?${qs}`);
      if (!res.ok) {
        throw new ApiClientError('FETCH_ERROR', `Failed: ${res.status}`, res.status);
      }
      const json = await res.json();
      return {
        wallet: json.data?.wallet ?? { id: null, balanceCents: 0, currency: 'USD' },
        items: json.data?.transactions ?? [],
        meta: json.meta ?? { total: 0, page: 1, pageSize: params?.limit ?? 50 },
      };
    },
    staleTime: 30_000,
  });
}

export function usePortalSupportTickets(params?: { status?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: ['portal-tickets', params],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const res = await authedFetch(`/api/v1/portal/support/tickets?${qs}`);
      if (!res.ok) {
        throw new ApiClientError('FETCH_ERROR', `Failed: ${res.status}`, res.status);
      }
      const json = await res.json();
      return {
        items: json.data?.tickets ?? [],
        meta: json.meta ?? { total: 0, page: 1, pageSize: params?.limit ?? 50 },
      };
    },
    staleTime: 30_000,
  });
}

// ── Portal actions (machine deactivation + ticket submission) ───────────

export function usePortalDeactivateMachine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { machineId: string; reason?: string }) => {
      const res = await authedFetch(`/api/v1/portal/machines/${vars.machineId}/deactivate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: vars.reason }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new ApiClientError(
          json?.error?.code ?? 'DEACTIVATE_FAILED',
          json?.error?.message ?? `Failed (${res.status})`,
          res.status,
        );
      }
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['portal-dashboard'] });
      qc.invalidateQueries({ queryKey: ['portal-machines'] });
      toast.success('Machine deactivated');
    },
    onError: (err: ApiClientError) => {
      toast.error(err.message ?? 'Failed to deactivate machine');
    },
  });
}

export function usePortalSubmitTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { subject: string; body: string; priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT' }) => {
      const res = await authedFetch('/api/v1/portal/support/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(vars),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new ApiClientError(
          json?.error?.code ?? 'TICKET_FAILED',
          json?.error?.message ?? `Failed (${res.status})`,
          res.status,
        );
      }
      const json = await res.json();
      return json.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['portal-dashboard'] });
      qc.invalidateQueries({ queryKey: ['portal-tickets'] });
      toast.success('Ticket submitted', {
        description: 'Our support team will respond within 24 hours.',
      });
    },
    onError: (err: ApiClientError) => {
      toast.error(err.message ?? 'Failed to submit ticket');
    },
  });
}
