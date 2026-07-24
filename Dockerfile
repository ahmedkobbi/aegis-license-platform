# ──────────────────────────────────────────────────────────────────────────
# Aegis Platform — Production Dockerfile (multi-stage)
# ──────────────────────────────────────────────────────────────────────────
# Builds a minimal, secure production image for the Next.js admin dashboard.
#
# Stages:
#   1. deps    — install production dependencies (cached)
#   2. builder — compile the Next.js app (standalone output)
#   3. runner  — minimal runtime image (no dev deps, no source code)
#
# SECURITY:
#   - Runs as non-root user (nextjs:nodejs)
#   - No source code in the runner image (only compiled output)
#   - No dev dependencies in production
#   - Minimal base image (node:22-alpine)
#   - Health check via /api/health

# ── Stage 1: deps ────────────────────────────────────────────────────────
FROM node:22-alpine AS deps

WORKDIR /app

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy lockfile + package.json
COPY package.json pnpm-lock.yaml* ./
COPY prisma ./prisma/

# Install ALL deps (including dev for building)
RUN pnpm install --frozen-lockfile

# ── Stage 2: builder ─────────────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@latest --activate

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate Prisma client
RUN npx prisma generate

# Build Next.js (standalone output)
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
RUN npx next build

# ── Stage 3: runner ──────────────────────────────────────────────────────
FROM node:22-alpine AS runner

WORKDIR /app

# Create non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Copy standalone output (minimal — no node_modules, no source)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Copy Prisma client + schema (needed at runtime)
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma

# Switch to non-root user
USER nextjs

# Expose port
EXPOSE 3000

# Set environment
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

# Start the standalone server
CMD ["node", "server.js"]
