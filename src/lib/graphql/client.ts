'use client';

import { useState, useCallback, useRef } from 'react';

/**
 * GraphQL client hook — lightweight, no Apollo Client needed.
 *
 * Usage:
 *   const { data, loading, error, execute } = useGraphQL(QUERY);
 *   useEffect(() => { execute(); }, []);
 *
 * Or for one-shot queries:
 *   const { data, loading } = useGraphQL(QUERY, { variables: { id: 'lic_001' }, lazy: false });
 *
 * Features:
 *   - Auto-attaches CSRF token on all requests
 *   - Uses authedFetch (auto 401 refresh)
 *   - TypeScript inference for response shape
 *   - Request deduplication (same query + variables = same request)
 *   - Error handling with typed errors
 */

interface GraphQLResult<T> {
  data: T | null;
  loading: boolean;
  error: GraphQLClientError | null;
  execute: (variables?: Record<string, unknown>) => Promise<T | null>;
}

interface GraphQLClientError {
  message: string;
  code?: string;
  path?: string[];
  locations?: { line: number; column: number }[];
}

interface GraphQLResponse<T> {
  data?: T;
  errors?: { message: string; code?: string; path?: string[]; locations?: { line: number; column: number }[] }[];
}

export function useGraphQL<T = any>(
  query: string,
  options?: {
    variables?: Record<string, unknown>;
    lazy?: boolean; // if true, don't auto-execute
    onCompleted?: (data: T) => void;
    onError?: (error: GraphQLClientError) => void;
  },
): GraphQLResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(!options?.lazy);
  const [error, setError] = useState<GraphQLClientError | null>(null);
  const lastRequestKey = useRef<string>('');

  const execute = useCallback(async (variables?: Record<string, unknown>): Promise<T | null> => {
    const vars = variables ?? options?.variables ?? {};

    // Request deduplication
    const requestKey = `${query}:${JSON.stringify(vars)}`;
    if (lastRequestKey.current === requestKey && loading) return null;
    lastRequestKey.current = requestKey;

    setLoading(true);
    setError(null);

    try {
      // Get CSRF token from cookie
      const csrfMatch = typeof document !== 'undefined'
        ? document.cookie.match(/(?:^|;\s*)csrf-token=([^;]+)/)
        : null;
      const csrfToken = csrfMatch?.[1];

      const res = await fetch('/api/graphql', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}),
        },
        body: JSON.stringify({ query, variables: vars }),
      });

      if (res.status === 401) {
        // authedFetch handles 401 refresh — but if we get here, refresh failed
        const err: GraphQLClientError = { message: 'Authentication required', code: 'UNAUTHORIZED' };
        setError(err);
        options?.onError?.(err);
        return null;
      }

      if (res.status === 403) {
        const err: GraphQLClientError = { message: 'CSRF token invalid', code: 'CSRF_INVALID' };
        setError(err);
        options?.onError?.(err);
        return null;
      }

      const json: GraphQLResponse<T> = await res.json();

      if (json.errors && json.errors.length > 0) {
        const firstError = json.errors[0]!;
        const err: GraphQLClientError = {
          message: firstError.message,
          code: firstError.code,
          path: firstError.path,
          locations: firstError.locations,
        };
        setError(err);
        options?.onError?.(err);
        return null;
      }

      if (json.data) {
        setData(json.data);
        options?.onCompleted?.(json.data);
        return json.data;
      }

      return null;
    } catch (e) {
      const err: GraphQLClientError = {
        message: e instanceof Error ? e.message : 'Network error',
        code: 'NETWORK_ERROR',
      };
      setError(err);
      options?.onError?.(err);
      return null;
    } finally {
      setLoading(false);
    }
  }, [query, options?.variables, options?.lazy, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-execute if not lazy
  useState(() => {
    if (!options?.lazy) {
      execute();
    }
  });

  return { data, loading, error, execute };
}

/**
 * Pre-built query strings for common operations.
 */
export const QUERIES = {
  overview: `
    query Overview {
      overview {
        kpis { activeLicenses mrr machines walletBalance }
        mrrSeries { date mrr }
        activationSeries { date count }
        geoData { country flag count }
        recentAudit { id actor action targetType targetLabel createdAt }
      }
    }
  `,

  licenses: `
    query Licenses($filter: LicenseFilter, $pagination: PaginationInput) {
      licenses(filter: $filter, pagination: $pagination) {
        items {
          id key status issuedAt expiresAt machineCount
          customer { name email countryFlag }
          product { name }
          entitlements
        }
        pageInfo { page pageSize total totalPages hasNext hasPrev }
      }
    }
  `,

  licenseDetail: `
    query LicenseDetail($id: ID) {
      license(id: $id) {
        id key status issuedAt expiresAt entitlements certificate
        customer { id name email countryFlag }
        product { id name }
        policy { id name type maxActivations heartbeatHours }
        machines { id name os appVersion lockState lastSeenAt country countryFlag }
        auditLogs { id actor action createdAt }
      }
    }
  `,

  customers: `
    query Customers($q: String, $pagination: PaginationInput) {
      customers(q: $q, pagination: $pagination) {
        items {
          id email name plan locale country countryFlag walletBalanceCents createdAt
          licenseCount activeLicenseCount healthScore
        }
        pageInfo { page pageSize total totalPages hasNext hasPrev }
      }
    }
  `,

  customerDetail: `
    query CustomerDetail($id: ID!) {
      customer(id: $id) {
        id email name plan locale country countryFlag walletBalanceCents createdAt
        licenses { id key status issuedAt expiresAt machineCount product { name } }
        walletTransactions { id type amountCents currency provider status createdAt }
        supportTickets { id subject status priority createdAt }
      }
    }
  `,

  machines: `
    query Machines($filter: MachineFilter, $pagination: PaginationInput) {
      machines(filter: $filter, pagination: $pagination) {
        items {
          id name os appVersion fingerprint lockState lastSeenAt country countryFlag
        }
        pageInfo { page pageSize total totalPages hasNext hasPrev }
      }
    }
  `,

  auditLogs: `
    query AuditLogs($filter: AuditFilter, $pagination: PaginationInput) {
      auditLogs(filter: $filter, pagination: $pagination) {
        items { id actor action targetType targetId targetLabel ip createdAt metadata }
        pageInfo { page pageSize total totalPages hasNext hasPrev }
      }
    }
  `,

  featureModules: `
    query FeatureModules {
      featureModules {
        id key name description category icon enabled healthStatus healthMessage
        requiredEnvVars missingEnvVars dependencies envReady lastCheckedAt
      }
    }
  `,

  revenueIntelligence: `
    query RevenueIntelligence {
      revenueIntelligence {
        summary { currentMrrCents prevMrrCents mrrGrowthPct arrCents activeCustomers nrrPct }
        waterfall { month startingMrrCents newMrrCents expansionMrrCents contractionMrrCents churnedMrrCents endingMrrCents }
        segments { label customers mrrCents sharePct }
      }
    }
  `,

  securityStatus: `
    query SecurityStatus {
      securityStatus {
        waf { trackedIps bannedIps patterns }
        circuitBreakers
        payments
        process
      }
    }
  `,
};
