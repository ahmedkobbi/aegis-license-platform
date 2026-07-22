# Aegis — Deployment Guide

Per master spec §13: "Three environments minimum: local, staging,
production — staging uses Stripe test mode and a separate signing
keypair from production."

## Environments

| Environment | URL pattern | Stripe | NOWPayments | Signing key |
|---|---|---|---|---|
| Local | `localhost:3000` | test keys | testnet | dev seed |
| Staging | `staging.*.aegis-demo.io` | `sk_test_*` | testnet | separate staging seed |
| Production | `*.aegis-demo.io` | `sk_live_*` | mainnet | KMS-backed (production) |

## Deployment checklist

### Staging
1. Copy `.env.staging.example` → `.env.staging` and fill in real values
2. Generate separate JWT + signing secrets: `openssl rand -hex 32`
3. Run `prisma migrate deploy` against the staging database
4. Run `prisma db seed` to populate test data
5. Deploy: `turbo build && docker build -t aegis-api:staging .`
6. Verify: `/api/health` returns 200, `/api/docs` loads Swagger
7. Test webhook endpoints with Stripe CLI: `stripe listen --forward-to localhost:4000/api/v1/webhooks/stripe`

### Production
1. **NEVER** copy staging secrets to production — generate fresh ones
2. Store all secrets in Doppler / AWS Secrets Manager / Vault — not in `.env` files
3. The signing private key must be generated inside KMS — never on disk
4. Run `prisma migrate deploy` against the production database
5. Deploy behind a load balancer with TLS 1.3 termination + HSTS
6. Configure Sentry + OpenTelemetry to production DSNs
7. Set up alerting on: error rate > 1%, `/validate` p95 > 150ms, webhook DLQ growth
8. Verify: Stripe webhook signature verification works with live keys
9. Verify: NOWPayments IPN signature verification works on mainnet

## Docker

```bash
# Build
docker build -f docker/Dockerfile.api -t aegis-api:latest .

# Run (requires env vars from secrets manager)
docker run -p 4000:4000 --env-file <(doppler secrets download --format=env) aegis-api:latest
```

## Database migrations

```bash
# Create a migration
npx prisma migrate dev --name add_feature_flags

# Apply to staging
npx prisma migrate deploy --env .env.staging

# Apply to production (gated CI step — never applied by hand)
npx prisma migrate deploy
```

## Rollback

Prisma migrations are forward-only. To roll back:
1. Create a new migration that reverses the change
2. Deploy via the same gated CI step
3. Never use `prisma migrate reset` in production — it drops all data
