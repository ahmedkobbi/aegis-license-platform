/**
 * GET / POST /api/graphql
 *
 * GraphQL endpoint — delegates to the Yoga handler.
 * Runs in Node.js runtime (not Edge) for Prisma + crypto access.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { graphqlHandler } from '@/lib/graphql/handler';

export async function GET(request: Request) {
  return graphqlHandler().fetch(request);
}

export async function POST(request: Request) {
  return graphqlHandler().fetch(request);
}
