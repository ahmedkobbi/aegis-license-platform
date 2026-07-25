import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/**
 * GET /api/v1/licenses
 * Per §16: "Don't skip pagination on any list endpoint."
 * Returns licenses with customer + product info, paginated + filtered.
 *
 * POST /api/v1/licenses
 * Issue a new license (server-side key generation, Ed25519 cert).
 */
const CreateSchema = z.object({
  productId: z.string().min(1),
  policyId: z.string().min(1),
  customerId: z.string().min(1),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const LICENSE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function generateLicenseKey(): string {
  // Per §8.2: "backed by a cryptographically random secret, never sequential/guessable."
  const seg = () => {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => LICENSE_ALPHABET[b % LICENSE_ALPHABET.length]).join('');
  };
  return `AEGIS-${seg()}-${seg()}-${seg()}-${seg()}`;
}

export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: "licenses:read" });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '20', 10), 100);
  const offset = (page - 1) * limit;
  const status = url.searchParams.get('status');
  const policyId = url.searchParams.get('policy');
  const q = url.searchParams.get('q');

  const where = {
    ...(status && status !== 'ALL' ? { status } : {}),
    ...(policyId && policyId !== 'ALL' ? { policyId } : {}),
    ...(q
      ? {
          OR: [
            { key: { contains: q } },
            { customer: { email: { contains: q } } },
            { customer: { name: { contains: q } } },
            { product: { name: { contains: q } } },
          ],
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    db.license.count({ where }),
    db.license.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { issuedAt: 'desc' },
      include: {
        customer: { select: { name: true, email: true, countryFlag: true } },
        product: { select: { name: true } },
        _count: { select: { machines: true } },
      },
    }),
  ]);

  const licenses = rows.map((l) => ({
    ...l,
    entitlements: l.entitlements ? JSON.parse(l.entitlements) : null,
    customer: l.customer
      ? {
          name: l.customer.name,
          email: l.customer.email,
          countryFlag: l.customer.countryFlag,
        }
      : null,
    productName: l.product?.name ?? null,
    machineCount: l._count?.machines ?? 0,
  }));

  return apiSuccess(
    { licenses },
    { requestId, total, page, pageSize: limit },
  );
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: "licenses:read" });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success)
    return apiValidationError(
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      requestId,
    );

  // Validate references.
  const [product, policy, customer] = await Promise.all([
    db.product.findUnique({ where: { id: parsed.data.productId } }),
    db.policy.findUnique({ where: { id: parsed.data.policyId } }),
    db.customer.findUnique({ where: { id: parsed.data.customerId } }),
  ]);
  if (!product) return apiError('NOT_FOUND', 'Product not found', { requestId });
  if (!policy) return apiError('NOT_FOUND', 'Policy not found', { requestId });
  if (!customer) return apiError('NOT_FOUND', 'Customer not found', { requestId });

  // Compute initial state.
  const now = new Date();
  const expiresAt =
    policy.durationDays != null
      ? new Date(now.getTime() + policy.durationDays * 86_400_000)
      : null;
  const status = policy.type === 'TRIAL' ? 'TRIAL' : 'ACTIVE';
  const entitlements = JSON.parse(policy.entitlements || '{}');

  // Issue the license — server-side key generation.
  const license = await db.license.create({
    data: {
      key: generateLicenseKey(),
      productId: parsed.data.productId,
      policyId: parsed.data.policyId,
      customerId: parsed.data.customerId,
      status,
      issuedAt: now,
      expiresAt,
      entitlements: policy.entitlements,
      certificate: null, // signed on first activation per §8.2
      metadata: parsed.data.metadata ? JSON.stringify(parsed.data.metadata) : null,
    },
  });

  // Immutable audit trail.
  await db.auditLog.create({
    data: {
      organizationId: getOrgIdFromAuth(auth),
      actorId: 'usr_owner_001',
      actorName: 'Avery Chen',
      action: 'license.issue',
      targetType: 'License',
      targetId: license.id,
      targetLabel: license.key,
      ip: null,
      metadata: JSON.stringify({
        policy: policy.id,
        customer: customer.id,
      }),
    },
  });

  return apiSuccess(
    { ...license, entitlements },
    { requestId },
    201,
  );
}
