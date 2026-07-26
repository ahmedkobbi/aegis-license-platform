import { apiSuccess, generateRequestId } from '@/lib/api-response';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/session';

/**
 * GET /api/v1/activations/live
 * Per §8.5: Real-time co-activation map — live activations as they happen.
 * Returns recent activations (last 5 minutes) with geo data for the live map.
 */
export async function GET(request: Request) {
  const auth = await requireAuth(request, { scope: '*:read' });
  if (!auth.ok) return auth.response!;

  const requestId = generateRequestId();
  const fiveMinAgo = new Date(Date.now() - 5 * 60_000);

  const recent = await db.machine.findMany({
    where: {
      deactivatedAt: null,
      lastSeenAt: { gte: fiveMinAgo },
    },
    select: {
      id: true,
      name: true,
      country: true,
      countryFlag: true,
      os: true,
      lastSeenAt: true,
    },
    orderBy: { lastSeenAt: 'desc' },
    take: 50,
  });

  const activations = recent.map((m) => ({
    machineId: m.id,
    machineName: m.name,
    country: m.country,
    countryFlag: m.countryFlag,
    os: m.os,
    lastSeenAt: m.lastSeenAt.toISOString(),
    lat: getLatForCountry(m.country ?? ''),
    lng: getLngForCountry(m.country ?? ''),
  }));

  return apiSuccess(
    {
      activations,
      count: activations.length,
      timestamp: new Date().toISOString(),
    },
    { requestId },
  );
}

function getLatForCountry(country: string): number {
  const coords: Record<string, number> = {
    Singapore: 1.35,
    France: 46.23,
    China: 35.86,
    Poland: 51.92,
    'Saudi Arabia': 23.89,
    Russia: 61.52,
    Nigeria: 9.08,
    Japan: 36.2,
    Canada: 56.13,
    Germany: 51.17,
    Qatar: 25.35,
    Ireland: 53.41,
  };
  return coords[country] ?? 0;
}

function getLngForCountry(country: string): number {
  const coords: Record<string, number> = {
    Singapore: 103.82,
    France: 2.21,
    China: 104.2,
    Poland: 19.15,
    'Saudi Arabia': 45.08,
    Russia: 105.32,
    Nigeria: 8.68,
    Japan: 138.25,
    Canada: -106.35,
    Germany: 10.45,
    Qatar: 51.18,
    Ireland: -8.24,
  };
  return coords[country] ?? 0;
}
