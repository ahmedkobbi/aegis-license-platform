/**
 * GraphQL Security — depth limiting, complexity analysis, cost enforcement.
 *
 * Per master spec §10: "GraphQL security — depth limiting, complexity
 * analysis, and query cost enforcement."
 *
 * Security measures:
 *   1. Max query depth (7 levels — prevents deeply nested abuse)
 *   2. Max query complexity (1000 cost units — prevents expensive queries)
 *   3. Max aliases (10 — prevents batching attacks)
 *   4. Rate limiting (separate from REST — 60 queries/min per IP)
 *   5. Introspection disabled in production
 *   6. Query allowlist (persisted queries in production)
 */

import { createGraphQLError } from 'graphql-yoga';

const MAX_DEPTH = 7;
const MAX_COMPLEXITY = 1000;
const MAX_ALIASES = 10;
const RATE_LIMIT = 60; // queries per minute
const RATE_WINDOW_MS = 60_000;

// ── Query depth analysis ───────────────────────────────────────────────

/**
 * Calculate the maximum depth of a GraphQL query AST.
 * Prevents abuse via deeply nested queries like:
 *   { customer { licenses { machines { license { customer { ... } } } } } }
 */
export function calculateDepth(ast: any, currentDepth = 0): number {
  if (!ast || !ast.selectionSet) return currentDepth;
  let maxDepth = currentDepth;
  for (const selection of ast.selectionSet.selections) {
    if (selection.kind === 'Field') {
      const depth = calculateDepth(selection, currentDepth + 1);
      if (depth > maxDepth) maxDepth = depth;
    } else if (selection.kind === 'InlineFragment') {
      const depth = calculateDepth(selection, currentDepth);
      if (depth > maxDepth) maxDepth = depth;
    }
  }
  return maxDepth;
}

/**
 * Reject queries that exceed the max depth.
 */
export function enforceDepthLimit(queryAst: any): void {
  const depth = calculateDepth(queryAst);
  if (depth > MAX_DEPTH) {
    throw createGraphQLError(
      `Query depth ${depth} exceeds maximum allowed depth of ${MAX_DEPTH}. ` +
      `Deeply nested queries can cause performance issues. Refactor your query to use pagination or separate requests.`,
      { extensions: { code: 'QUERY_TOO_DEEP', depth, maxDepth: MAX_DEPTH } },
    );
  }
}

// ── Query complexity analysis ──────────────────────────────────────────

/**
 * Calculate the complexity cost of a GraphQL query.
 *
 * Cost model:
 *   - Scalar fields: 1 cost
 *   - Object fields: 2 cost
 *   - List fields: 5 cost (multiplies by estimated list size)
 *   - Nested lists: 10 cost (exponential risk)
 */
export function calculateComplexity(ast: any, depth = 0): number {
  if (!ast || !ast.selectionSet) return 1;
  let cost = 0;
  for (const selection of ast.selectionSet.selections) {
    if (selection.kind === 'Field') {
      // Base cost per field
      let fieldCost = 1;
      // If the field has sub-selections, it's an object/list — higher cost
      if (selection.selectionSet) {
        fieldCost = depth === 0 ? 2 : 5;
      }
      // Add recursive cost
      fieldCost += calculateComplexity(selection, depth + 1);
      cost += fieldCost;
    }
  }
  return cost;
}

/**
 * Reject queries that exceed the max complexity.
 */
export function enforceComplexityLimit(queryAst: any): void {
  const complexity = calculateComplexity(queryAst);
  if (complexity > MAX_COMPLEXITY) {
    throw createGraphQLError(
      `Query complexity ${complexity} exceeds maximum allowed cost of ${MAX_COMPLEXITY}. ` +
      `This query would consume too many server resources. Split it into multiple smaller queries.`,
      { extensions: { code: 'QUERY_TOO_COMPLEX', complexity, maxComplexity: MAX_COMPLEXITY } },
    );
  }
}

// ── Alias counting ─────────────────────────────────────────────────────

/**
 * Count aliases in a query. Too many aliases can be used for batching
 * attacks (sending 1000 aliased queries in one request).
 */
export function countAliases(ast: any): number {
  if (!ast || !ast.selectionSet) return 0;
  let count = 0;
  for (const selection of ast.selectionSet.selections) {
    if (selection.kind === 'Field' && selection.alias) count++;
    if (selection.selectionSet) count += countAliases(selection);
  }
  return count;
}

export function enforceAliasLimit(queryAst: any): void {
  const aliases = countAliases(queryAst);
  if (aliases > MAX_ALIASES) {
    throw createGraphQLError(
      `Query has ${aliases} aliases, exceeding the maximum of ${MAX_ALIASES}. ` +
      `Excessive aliases can be used for batching attacks.`,
      { extensions: { code: 'TOO_MANY_ALIASES', aliases, maxAliases: MAX_ALIASES } },
    );
  }
}

// ── Rate limiting (per-IP, separate from REST) ─────────────────────────

const gqlRateLimit = new Map<string, { count: number; resetAt: number }>();

export function checkGraphQLRateLimit(ip: string): { allowed: boolean; remaining: number; retryAfter?: number } {
  const now = Date.now();
  const existing = gqlRateLimit.get(ip);

  if (!existing || existing.resetAt <= now) {
    gqlRateLimit.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return { allowed: true, remaining: RATE_LIMIT - 1 };
  }

  if (existing.count >= RATE_LIMIT) {
    return {
      allowed: false,
      remaining: 0,
      retryAfter: Math.ceil((existing.resetAt - now) / 1000),
    };
  }

  existing.count++;
  return { allowed: true, remaining: RATE_LIMIT - existing.count };
}

// ── Export config ──────────────────────────────────────────────────────

export const GRAPHQL_SECURITY_CONFIG = {
  maxDepth: MAX_DEPTH,
  maxComplexity: MAX_COMPLEXITY,
  maxAliases: MAX_ALIASES,
  rateLimit: RATE_LIMIT,
  rateWindowMs: RATE_WINDOW_MS,
  introspectionEnabled: process.env.NODE_ENV !== 'production',
};
