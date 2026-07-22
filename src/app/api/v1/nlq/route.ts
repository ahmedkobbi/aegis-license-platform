import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { processNLQ } from '@/lib/enterprise-features';

/**
 * POST /api/v1/nlq
 * #11: Natural Language Query — accepts plain text, returns navigation action.
 * In production: LLM-powered. For demo: pattern-matching engine.
 */
export async function POST(request: Request) {
  const requestId = generateRequestId();
  const body = await request.json().catch(() => ({}));
  const query = (body as { query?: string }).query ?? '';

  if (!query.trim()) {
    return apiSuccess({
      query: '',
      interpreted: 'Empty query',
      action: { type: 'none', params: {} },
      response: 'Please type a question.',
      confidence: 0,
    }, { requestId });
  }

  const result = processNLQ(query);
  return apiSuccess(result, { requestId });
}
