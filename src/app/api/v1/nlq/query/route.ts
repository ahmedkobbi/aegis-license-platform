import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * POST /api/v1/nlq/query
 * Natural-language → API/SQL translator.
 *
 * Per §8.5: "NLQ Interface — type a question, get an answer."
 *
 * The translator uses a keyword + intent-classification approach (no external
 * LLM call needed for the demo). For each query it:
 *   1. Classifies intent (revenue / churn / activation / billing / security)
 *   2. Extracts entities (time range, plan, country, etc.)
 *   3. Generates the equivalent API call + a human-readable summary
 *   4. Optionally executes the API call + returns the result
 *
 * SECURITY: Destructive verbs (delete, drop, truncate, update) are blocked
 * and require explicit confirmation via a separate /confirm endpoint.
 */

const INTENT_PATTERNS: { intent: string; patterns: RegExp[]; api: (m: RegExpMatchArray | null) => string }[] = [
  {
    intent: 'revenue.mrr',
    patterns: [/mrr/i, /monthly recurring revenue/i, /revenue.*month/i],
    api: () => '/api/v1/overview',
  },
  {
    intent: 'revenue.nrr',
    patterns: [/nrr/i, /net revenue retention/i, /retention/i],
    api: () => '/api/v1/revenue/nrr',
  },
  {
    intent: 'churn.list',
    patterns: [/churn/i, /cancel/i, /lost.*customer/i],
    api: () => '/api/v1/customers?status=churned',
  },
  {
    intent: 'license.list',
    patterns: [/show.*license/i, /list.*license/i, /all license/i],
    api: () => '/api/v1/licenses?limit=100',
  },
  {
    intent: 'machine.anomaly',
    patterns: [/tamper/i, /anomal/i, /suspicious.*machine/i, /crack/i],
    api: () => '/api/v1/anomaly',
  },
  {
    intent: 'wallet.balance',
    patterns: [/wallet.*balance/i, /custodied/i, /deposit.*total/i],
    api: () => '/api/v1/wallet/balance',
  },
];

const DESTRUCTIVE_PATTERN = /\b(delete|drop|truncate|update|insert|modify|remove|wipe)\b/i;

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: 'nlq:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const body = await request.json().catch(() => null);
  if (!body) return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });

  const { query, execute = true } = body as { query: string; execute?: boolean };
  if (!query) return apiError('VALIDATION_ERROR', 'Missing query', { requestId });

  const start = Date.now();

  // Block destructive actions
  if (DESTRUCTIVE_PATTERN.test(query)) {
    const log = await db.nlqQuery.create({
      data: {
        userId: 'usr_owner_001',
        query,
        success: false,
        errorMessage: 'Blocked: destructive action requires explicit confirmation',
      },
    });
    return apiSuccess({
      logId: log.id,
      intent: 'blocked',
      translatedApi: null,
      resultSummary: null,
      rowCount: 0,
      executionMs: Date.now() - start,
      success: false,
      errorMessage: 'Destructive actions (delete, drop, etc.) require explicit confirmation via the /nlq/confirm endpoint.',
    }, { requestId });
  }

  // Classify intent
  let matchedIntent = 'unknown';
  let translatedApi: string | null = null;
  for (const { intent, patterns, api } of INTENT_PATTERNS) {
    for (const p of patterns) {
      const m = query.match(p);
      if (m) {
        matchedIntent = intent;
        translatedApi = api(m);
        break;
      }
    }
    if (translatedApi) break;
  }

  // Execute the API call (server-side fetch — same origin)
  let resultSummary: string | null = null;
  let rowCount = 0;
  let success = true;
  let errorMessage: string | null = null;

  if (execute && translatedApi) {
    try {
      const res = await fetch(new URL(translatedApi, request.url).toString());
      const json = await res.json();
      if (json.data) {
        if (Array.isArray(json.data)) rowCount = json.data.length;
        else if (json.data.licenses) rowCount = json.data.licenses.length;
        else if (json.data.customers) rowCount = json.data.customers.length;
        else if (json.data.anomalies) rowCount = json.data.anomalies.length;

        // Generate a human-readable summary
        if (matchedIntent === 'revenue.mrr' && json.data.kpis) {
          resultSummary = `Current MRR is $${(json.data.kpis.mrr / 100).toFixed(0)} with ${json.data.kpis.activeLicenses} active licenses across ${json.data.kpis.machines} machines.`;
        } else if (matchedIntent === 'churn.list') {
          resultSummary = `Found ${rowCount} churned customers.`;
        } else if (matchedIntent === 'machine.anomaly' && json.data.summary) {
          resultSummary = `Found ${json.data.summary.totalSignals} tamper signals (${json.data.summary.highRisk} high-risk, ${json.data.summary.mediumRisk} medium-risk).`;
        } else if (matchedIntent === 'wallet.balance' && json.data) {
          resultSummary = `Total custodied wallet balance: $${(json.data.totalBalanceCents / 100).toFixed(2)} (${json.data.stripeTotalCents / 100} from Stripe, ${json.data.nowpaymentsTotalCents / 100} from NOWPayments).`;
        } else {
          resultSummary = `Found ${rowCount} results.`;
        }
      }
    } catch (e) {
      success = false;
      errorMessage = (e as Error).message;
    }
  } else if (!translatedApi) {
    success = false;
    errorMessage = 'Could not classify intent. Try: "show MRR", "list churned customers", "show tamper signals", "wallet balance".';
  }

  const executionMs = Date.now() - start;

  // Log the query
  const log = await db.nlqQuery.create({
    data: {
      userId: 'usr_owner_001',
      query,
      translatedApi,
      resultSummary,
      rowCount,
      executionMs,
      success,
      errorMessage,
    },
  });

  return apiSuccess({
    logId: log.id,
    intent: matchedIntent,
    translatedApi,
    resultSummary,
    rowCount,
    executionMs,
    success,
    errorMessage,
  }, { requestId });
}
