# @aegis/api — NestJS 11 Backend

> The identity + licensing authority for the Aegis platform.

## Architecture

Per master spec §5: **modular monolith** — one NestJS app with clean module boundaries. Split a module into its own service later only if scale genuinely demands it.

```
src/
├── main.ts                     # Bootstrap: Fastify, helmet, validation, Swagger
├── app.module.ts               # Root module — imports all feature modules
├── common/
│   ├── env.ts                  # Zod-validated environment schema
│   └── exception.filter.ts     # Global exception filter (never leaks stack traces)
├── prisma/
│   └── prisma.module.ts        # PrismaClient + serializable tx helper
├── identity/                   # §8.1 — auth, passkey, TOTP, device grant, RBAC
│   ├── identity.module.ts
│   ├── identity.controller.ts  # POST /login, /login/totp, /signup, /refresh, /logout
│   ├── identity.service.ts     # Argon2id, JWT, refresh-token rotation + reuse detection
│   ├── passkey.service.ts      # WebAuthn/FIDO2 via @simplewebauthn/server
│   ├── totp.service.ts         # RFC 6238 TOTP + backup codes
│   └── device-auth.service.ts  # OAuth 2.0 Device Authorization Grant (RFC 8628)
├── strategies/
│   ├── jwt.strategy.ts         # Bearer token validation
│   └── api-key.strategy.ts     # X-API-Key validation (scoped, rate-limited)
├── guards/
│   ├── jwt-auth.guard.ts       # JWT auth guard
│   └── casl-ability.factory.ts # RBAC + ABAC via @casl/ability
├── licensing/                  # §8.2-8.3 — activate, heartbeat, deactivate, validate
│   ├── licensing.module.ts
│   ├── licensing.controller.ts # POST /activate, /heartbeat, /deactivate, /validate, /commands
│   ├── licensing.service.ts    # License state machine, seat enforcement
│   └── signing.service.ts      # Ed25519 sign/verify (KMS-backed in prod)
├── billing/                    # §8.4, §8.10 — Stripe + NOWPayments + wallet
│   ├── billing.module.ts
│   ├── billing.controller.ts   # POST /webhooks/stripe, /webhooks/nowpayments
│   ├── stripe-webhook.service.ts  # Stripe event → license-state transition
│   ├── nowpayments.service.ts  # IPN → wallet credit (atomic + verified)
│   ├── wallet.service.ts       # Append-only ledger (serializable tx)
│   └── dunning.service.ts      # past_due → grace → suspend → reactivate
├── audit/                      # §8.9 — immutable append-only log
│   ├── audit.module.ts
│   ├── audit.service.ts        # INSERT-only (no UPDATE/DELETE from app layer)
│   └── audit.interceptor.ts    # Auto-logs @AuditAction()-decorated routes
├── notifications/              # §8.8 — email + outbound webhooks
│   ├── notifications.module.ts
│   ├── notifications.service.ts # Central dispatch
│   ├── email.service.ts        # Resend + react-email (locale-aware)
│   └── webhook-dispatcher.service.ts # Signed payloads + exponential backoff + DLQ
├── entitlements/               # §8.2 — feature flags + usage metering
│   ├── entitlements.module.ts
│   ├── entitlements.controller.ts # GET /evaluate, POST /report, GET /current
│   ├── entitlements.service.ts # Hierarchical resolution (LICENSE→CUSTOMER→PLAN→ORG)
│   └── usage.service.ts        # Append-only events + period rollups
├── dto/
│   └── auth.dto.ts             # Zod + class-validator DTOs
└── health/
    ├── health.module.ts
    └── health.controller.ts    # /health, /ready, /signing-key
```

## Quickstart

```bash
# 1. Install
cd apps/api
npm install

# 2. Set up environment
cp .env.example .env
# Edit .env with real values (DATABASE_URL, JWT secrets, Stripe keys, etc.)

# 3. Database
npx prisma generate
npx prisma migrate dev
npm run prisma:seed

# 4. Run
npm run start:dev
# → http://localhost:4000
# → API docs at http://localhost:4000/api/docs
```

## Key design decisions

### Security (per §10)
- **Argon2id** for password hashing (tuned memory/time cost)
- **JWT** access tokens (15 min) + **rotating refresh tokens** with **reuse detection**
- **Ed25519** license certificate signing (KMS-backed in production)
- **WebAuthn/FIDO2** passkeys as primary auth (@simplewebauthn/server)
- **TOTP** fallback (RFC 6238) with 10 single-use backup codes
- **CASL** RBAC/ABAC (Owner, Admin, Billing, Support, ReadOnly, Customer)
- **Helmet** + strict CSP + explicit CORS allow-list
- **Throttler** rate limiting (tight on auth, capped on /validate + /heartbeat)
- **ValidationPipe** (whitelist + forbidNonWhitelisted) on every DTO
- **Global exception filter** — never leaks stack traces in production
- **Append-only audit log** — INSERT + SELECT only (enforced at DB level)

### Wallet ledger invariant (per §10)
`Wallet.balanceCents` is **never** written directly. The `WalletService.creditWallet()` method runs inside a serializable transaction that inserts the `WalletTransaction` row AND updates the balance atomically. A Postgres trigger enforces this at the DB level.

### Webhook reliability (per §8.11)
Outbound webhooks are signed (HMAC-SHA256), retried with exponential backoff (1m → 5m → 30m → 2h), and dead-lettered after 5 failures. Inbound webhooks (Stripe, NOWPayments) are signature-verified + idempotent via event IDs.

## License

MIT.
