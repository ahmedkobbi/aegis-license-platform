import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { db } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/password';
import { requireAuth } from '@/lib/session';
import { z } from 'zod';
import { createHash } from 'node:crypto';

/**
 * Profile module — self-service account management for BOTH actors:
 *
 *   ┌────────────────────────────────────────────────────────────────────┐
 *   │ Actor        │ role         │ linkedRow        │ editable fields    │
 *   ├────────────────────────────────────────────────────────────────────┤
 *   │ Owner/Staff  │ OWNER/ADMIN/ │ User             │ name, email, pwd   │
 *   │              │ BILLING/...  │                  │                    │
 *   │ Customer     │ CUSTOMER     │ User → Customer  │ name, pwd (NOT     │
 *   │              │              │                  │ email — readonly)  │
 *   └────────────────────────────────────────────────────────────────────┘
 *
 * Why one endpoint for both?
 *   - Same UX: a logged-in user goes to "Profile", sees their own row.
 *   - Role-awareness drives the permission matrix — no chance of the wrong
 *     endpoint leaking a forbidden field.
 *   - Single audit trail (`profile.update`, `profile.password.change`).
 *
 * SECURITY INVARIANTS:
 *   1. `passwordHash` is NEVER returned in any response — only the boolean
 *      `hasPassword` is exposed.
 *   2. Customer PATCH silently ignores `email` in the body (Zod schema
 *      doesn't even accept it). Erroring would let attackers probe the
 *      schema. Silently dropping is the OWASP-aligned choice.
 *   3. Owner PATCH on `email` resets `emailVerifiedAt` to null — the new
 *      address must be re-verified.
 *   4. Every PATCH writes an immutable AuditLog entry with old/new values
 *      for `name` and `email` (NEVER for password — only the fact).
 */

// ── GET /api/v1/profile ─────────────────────────────────────────────────
export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const user = auth.user!;

  // Customer-role session → also load the linked Customer row.
  if (user.role === 'CUSTOMER') {
    if (!user.id) {
      return apiError('SERVER_ERROR', 'Session missing user id', { requestId, status: 500 });
    }
    const userRow = await db.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        organizationId: true,
        customerId: true,
        emailVerifiedAt: true,
        mfaEnabled: true,
        locale: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!userRow?.customerId) {
      return apiError('NOT_FOUND', 'Customer account not linked to this user', { requestId });
    }
    const customer = await db.customer.findUnique({
      where: { id: userRow.customerId },
      select: {
        id: true,
        email: true,
        name: true,
        plan: true,
        locale: true,
        country: true,
        countryFlag: true,
        walletBalanceCents: true,
        emailVerifiedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!customer) {
      return apiError('NOT_FOUND', 'Customer record not found', { requestId });
    }
    return apiSuccess(
      {
        actor: 'customer',
        user: userRow,
        customer,
        // Permission matrix exposed to the client so the UI can disable
        // fields without guessing.
        permissions: {
          canEditName: true,
          canEditEmail: false, // ← the rule the user asked for
          canChangePassword: true,
          canEditEmailReason: 'Email is readonly for customers — only an owner can change it.',
        },
      },
      { requestId },
    );
  }

  // Staff session — return the User row.
  const userRow = await db.user.findUnique({
    where: { id: user.id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      organizationId: true,
      customerId: true,
      emailVerifiedAt: true,
      mfaEnabled: true,
      locale: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!userRow) {
    return apiError('NOT_FOUND', 'User record not found', { requestId });
  }
  return apiSuccess(
    {
      actor: 'staff',
      user: userRow,
      permissions: {
        canEditName: true,
        canEditEmail: true, // owners/admins can change their own email
        canChangePassword: true,
      },
    },
    { requestId },
  );
}

// ── PATCH /api/v1/profile ───────────────────────────────────────────────
//
// Two Zod schemas — picked based on role. CRITICAL: the customer schema
// does NOT accept `email`. If we used a permissive schema and filtered
// email in code, a future refactor could leak it. Schema-level rejection
// is the structural guarantee.

const CustomerPatchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  // `email` is intentionally absent. If sent, Zod's default behavior is to
  // strip unknown keys — so it's silently ignored. (We pass .strict()?
  // No — strict would 400 the request, which leaks schema info. Strip is
  // the right call.)
});

const StaffPatchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  email: z.string().email().max(254).optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  // Tighter rate limit than default — profile changes are rare.
  const rl = await checkRateLimit(`rl:profile:patch:${auth.user!.id}`, {
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return apiError('RATE_LIMITED', 'Too many profile edits — slow down', {
      requestId,
      status: 429,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId });
  }

  const user = auth.user!;
  const isCustomer = user.role === 'CUSTOMER';

  // Customer flow: customer schema only accepts `name`. Email is silently
  // dropped (Zod default = strip unknown keys).
  if (isCustomer) {
    const parsed = CustomerPatchSchema.safeParse(body);
    if (!parsed.success) {
      return apiValidationError(
        parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
        requestId,
      );
    }
    const { name } = parsed.data;
    if (name === undefined) {
      return apiSuccess(
        { updated: false, message: 'No updatable fields supplied.' },
        { requestId },
      );
    }
    const userRow = await db.user.findUnique({
      where: { id: user.id },
      select: { customerId: true },
    });
    if (!userRow?.customerId) {
      return apiError('NOT_FOUND', 'Customer account not linked', { requestId });
    }
    const customer = await db.customer.findUnique({
      where: { id: userRow.customerId },
      select: { name: true, email: true },
    });
    if (!customer) {
      return apiError('NOT_FOUND', 'Customer record not found', { requestId });
    }
    const oldName = customer.name;
    await db.$transaction([
      db.customer.update({
        where: { id: userRow.customerId },
        data: { name },
      }),
      db.user.update({
        where: { id: user.id },
        data: { name },
      }),
      db.auditLog.create({
        data: {
          organizationId: user.organizationId,
          actorId: user.id,
          actorName: user.email,
          action: 'profile.update',
          targetType: 'customer',
          targetId: userRow.customerId,
          targetLabel: customer.email,
          ip,
          metadata: JSON.stringify({
            field: 'name',
            oldValue: oldName,
            newValue: name,
            selfService: true,
          }),
        },
      }),
    ]);
    return apiSuccess(
      { updated: true, fields: ['name'], name },
      { requestId },
    );
  }

  // Staff flow: staff schema accepts `name` + `email`.
  const parsed = StaffPatchSchema.safeParse(body);
  if (!parsed.success) {
    return apiValidationError(
      parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
      requestId,
    );
  }
  const { name, email } = parsed.data;
  const updates: { name?: string; email?: string; emailVerifiedAt?: Date | null } = {};
  if (name !== undefined) updates.name = name;
  if (email !== undefined) {
    // Email uniqueness check (User.email is globally unique).
    const clash = await db.user.findUnique({ where: { email } });
    if (clash && clash.id !== user.id) {
      return apiError('CONFLICT', 'Email already in use', { requestId, status: 409 });
    }
    updates.email = email;
    updates.emailVerifiedAt = null; // force re-verification
  }
  if (Object.keys(updates).length === 0) {
    return apiSuccess(
      { updated: false, message: 'No updatable fields supplied.' },
      { requestId },
    );
  }

  const oldRow = await db.user.findUnique({
    where: { id: user.id },
    select: { name: true, email: true },
  });
  if (!oldRow) {
    return apiError('NOT_FOUND', 'User record not found', { requestId });
  }

  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: updates }),
    db.auditLog.create({
      data: {
        organizationId: user.organizationId,
        actorId: user.id,
        actorName: user.email,
        action: 'profile.update',
        targetType: 'user',
        targetId: user.id,
        targetLabel: user.email,
        ip,
        metadata: JSON.stringify({
          fields: Object.keys(updates),
          oldName: oldRow.name,
          newName: updates.name ?? oldRow.name,
          oldEmail: oldRow.email,
          newEmail: updates.email ?? oldRow.email,
          emailVerificationReset: updates.email !== undefined,
          selfService: true,
        }),
      },
    }),
  ]);

  return apiSuccess({ updated: true, fields: Object.keys(updates) }, { requestId });
}

// ── Helpers re-exported for the password subroute ──────────────────────
export { hashPassword, verifyPassword, createHash };
