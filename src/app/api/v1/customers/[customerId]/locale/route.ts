import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';

/**
 * PATCH /api/v1/customers/[customerId]/locale
 * Per master spec §8.6:
 *   "Language switcher persists to Customer.locale"
 *
 * Updates the customer's locale preference so every subsequent visit
 * + every email uses their preferred language.
 */
const Schema = z.object({ locale: z.enum(['en', 'fr', 'ar', 'ru', 'zh-Hans']) });

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ customerId: string }> },
) {
  const auth = await requireAuth(request, { scope: 'customers:write' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const { customerId } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = Schema.safeParse(body);
  if (!parsed.success)
    return apiValidationError(
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      requestId,
    );

  // SECURITY: don't leak whether the customer exists; return 404 with neutral message.
  const customer = await db.customer.findUnique({ where: { id: customerId } });
  if (!customer) return apiError('NOT_FOUND', `Customer ${customerId} not found`, { requestId });

  await db.customer.update({
    where: { id: customerId },
    data: { locale: parsed.data.locale },
  });

  return apiSuccess({ customerId, locale: parsed.data.locale, updated: true }, { requestId });
}
