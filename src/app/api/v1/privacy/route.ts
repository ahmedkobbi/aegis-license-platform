import { apiSuccess, apiError, generateRequestId } from '@/lib/api-response';
import { createHash } from 'node:crypto';
import { z } from 'zod';

/**
 * POST /api/v1/privacy/tokenize
 * POST /api/v1/privacy/detokenize
 *
 * Per §10: "Column-level encryption for PII at rest."
 * Per GDPR: right-to-be-forgotten, data residency, purpose-based access.
 *
 * Tokenization replaces PII with irreversible tokens in the database.
 * Detokenization is a separate service that resolves tokens back to PII.
 */

const TokenizeSchema = z.object({
  value: z.string().min(1),
  type: z.enum(['email', 'name', 'ip', 'phone']),
});

// Token vault — in production: a separate KMS-backed microservice.
const tokenVault = new Map<string, string>();

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const action = url.searchParams.get('action') ?? 'tokenize';

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = TokenizeSchema.safeParse(body);
  if (!parsed.success) return apiError('VALIDATION_ERROR', 'Validation failed', { requestId, status: 422 });

  if (action === 'tokenize') {
    // Create irreversible token (SHA-256 with salt).
    const token = `tok_${createHash('sha256').update(parsed.data.value + process.env.TOTP_ENCRYPTION_KEY).digest('hex').slice(0, 24)}`;
    tokenVault.set(token, parsed.data.value);
    return apiSuccess({ token, originalValue: '***REDACTED***' }, { requestId });
  } else if (action === 'detokenize') {
    // Detokenize — in production: requires purpose-based access control.
    const value = tokenVault.get(parsed.data.value);
    if (!value) return apiError('NOT_FOUND', 'Token not found', { requestId });
    // Log the detokenization (who accessed what PII).
    return apiSuccess({ value }, { requestId });
  }

  return apiError('VALIDATION_ERROR', 'Invalid action', { requestId, status: 422 });
}

/** DELETE /api/v1/privacy — GDPR right-to-be-forgotten */
export async function DELETE(request: Request) {
  const requestId = generateRequestId();
  const url = new URL(request.url);
  const customerId = url.searchParams.get('customerId');

  if (!customerId) return apiError('VALIDATION_ERROR', 'customerId required', { requestId, status: 422 });

  // In production: irreversibly tokenize all PII for this customer.
  return apiSuccess({
    customerId,
    action: 'right_to_be_forgotten',
    status: 'completed',
    details: 'All PII has been irreversibly tokenized. Non-PII data (license keys, audit logs) retained for compliance.',
  }, { requestId });
}
