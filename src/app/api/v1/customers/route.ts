import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { z } from 'zod';
import { requireAuth } from '@/lib/session';
import { getOrgIdFromAuth } from '@/lib/tenant';

/** GET/POST /api/v1/customers — list + create customers */
const CreateSchema = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  plan: z.string().default('starter'),
  locale: z.string().default('en'),
  country: z.string().optional(),
  countryFlag: z.string().optional(),
});

const ORG_ID = 'org_aegis_demo';

export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: "customers:read" });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const url = new URL(request.url);
  const q = url.searchParams.get('q');
  const page = parseInt(url.searchParams.get('page') ?? '1', 10);
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '20', 10), 100);
  const offset = (page - 1) * limit;

  const where = {
    organizationId: ORG_ID,
    ...(q
      ? {
          OR: [
            { email: { contains: q } },
            { name: { contains: q } },
            { country: { contains: q } },
          ],
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    db.customer.count({ where }),
    db.customer.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return apiSuccess(
    { customers: rows },
    { requestId, total, page, pageSize: limit },
  );
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { scope: "customers:read" });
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

  // Enforce uniqueness within org.
  const existing = await db.customer.findFirst({
    where: { organizationId: ORG_ID, email: parsed.data.email },
  });
  if (existing)
    return apiError('CONFLICT', 'Customer with this email already exists', { requestId });

  const customer = await db.customer.create({
    data: {
      organizationId: ORG_ID,
      email: parsed.data.email,
      name: parsed.data.name ?? null,
      plan: parsed.data.plan,
      locale: parsed.data.locale,
      country: parsed.data.country ?? null,
      countryFlag: parsed.data.countryFlag ?? null,
      walletBalanceCents: 0,
    },
  });

  return apiSuccess(customer, { requestId }, 201);
}
