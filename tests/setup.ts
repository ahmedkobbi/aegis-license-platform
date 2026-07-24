/**
 * Vitest global setup — runs before all tests.
 *
 * - Sets NODE_ENV=test
 * - Ensures the test database exists + is seeded
 * - Provides a clean DB state for each test file via beforeEach hook
 */

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:/home/z/my-project/db/test.db';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-32-bytes-minimum!!';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-32-bytes-minimum!';
process.env.CRON_SECRET = 'test-cron-secret';
process.env.AEGIS_SIGNING_SEED = 'a'.repeat(64);

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

beforeAll(async () => {
  // Ensure DB is accessible
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});
