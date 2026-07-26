/**
 * GET / POST /api/graphql
 *
 * GraphQL endpoint — Yoga server with auth + security.
 * Runs in Node.js runtime (not Edge) for Prisma + crypto access.
 */

import { createYoga } from 'graphql-yoga';
import { typeDefs } from './schema';
import { resolvers } from './resolvers';
import {
  enforceDepthLimit,
  enforceComplexityLimit,
  enforceAliasLimit,
  checkGraphQLRateLimit,
  GRAPHQL_SECURITY_CONFIG,
} from './security';
import { verifyJwt } from '../jwt';
import { db } from '../db';
import { logger } from '../logger';

// Lazy-init: createYoga is only constructed on first request, not at
// module evaluation time. This prevents Next.js build-time page data
// collection from trying to parse the schema (which uses a compressed
// SDL format that the strict parser rejects).
let yogaInstance: ReturnType<typeof createYoga> | null = null;

function getYoga() {
  if (!yogaInstance) {
    yogaInstance = createYoga({
      schema: { typeDefs, resolvers } as any,
      graphqlEndpoint: '/api/graphql',
      introspection: GRAPHQL_SECURITY_CONFIG.introspectionEnabled,
      context: async ({ request }: any) => {
        const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';

        const rl = checkGraphQLRateLimit(ip);
        if (!rl.allowed) {
          throw new Error(`GraphQL rate limit exceeded. Retry after ${rl.retryAfter}s.`);
        }

        let user: { id: string; email: string; role: string; organizationId: string } | null = null;

        const cookieHeader = request.headers.get('cookie') ?? '';
        const accessToken = cookieHeader.split('; ').find((c: string) => c.startsWith('aegis_access_token='))?.split('=')[1];

        if (accessToken) {
          const payload = await verifyJwt(accessToken, 'access');
      if (payload) {
        const dbUser = await db.user.findUnique({
          where: { id: payload.sub },
          select: { id: true, email: true, role: true, organizationId: true },
        });
        if (dbUser) user = dbUser;
      }
    }

    if (!user) {
      const apiKey = request.headers.get('x-api-key');
      if (apiKey) {
        const { createHash } = await import('node:crypto');
        const keyHash = createHash('sha256').update(apiKey).digest('hex');
        const record = await db.apiKey.findUnique({
          where: { keyHash },
          select: { id: true, organizationId: true, revoked: true },
        });
        if (record && !record.revoked) {
          user = { id: `apikey:${record.id}`, email: '', role: 'OWNER', organizationId: record.organizationId };
          db.apiKey.update({ where: { id: record.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
        }
      }
    }

    return { user, ip, db };
  },
  plugins: [
    {
      onParse({ params }: any) {
        try {
          const { parse } = require('graphql');
          const ast = parse(params.source);
          enforceDepthLimit(ast);
          enforceComplexityLimit(ast);
          enforceAliasLimit(ast);
        } catch (e: any) {
          if (e.extensions?.code?.startsWith('QUERY_') || e.extensions?.code === 'TOO_MANY_ALIASES') throw e;
        }
      },
      onError({ errors }: any) {
        for (const error of errors) {
          logger.error('GraphQL error', { message: error.message, code: error.extensions?.code });
        }
      },
    },
  ],
  cors: false as any,
  maskedErrors: process.env.NODE_ENV === 'production',
} as any);
  }
  return yogaInstance;
}

export { getYoga as graphqlHandler };
