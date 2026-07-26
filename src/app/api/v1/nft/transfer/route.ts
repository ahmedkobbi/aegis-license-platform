import { apiSuccess, apiError, apiValidationError, generateRequestId } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/api-middleware';
import { requireAuth } from '@/lib/session';
import { db } from '@/lib/db';
import { z } from 'zod';

const Schema = z.object({
  nftMintId: z.string().min(1),
  toAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid wallet address'),
  transferType: z.enum(['sale', 'gift', 'escrow', 'return']).default('gift'),
  salePriceEth: z.number().positive().optional(),
});

export async function POST(request: Request) {
  const requestId = generateRequestId();
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`rl:nft-transfer:${ip}`, { limit: 20, windowMs: 3600_000 });
  if (!rl.allowed) return apiError('RATE_LIMITED', 'Too many transfers', { requestId, status: 429 });

  const auth = await requireAuth(request, { role: ['OWNER', 'ADMIN'] });
  if (!auth.ok) return auth.response!;

  let body: unknown;
  try { body = await request.json(); } catch { return apiError('VALIDATION_ERROR', 'Invalid JSON', { requestId }); }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return apiValidationError(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId);

  const nft = await db.nftMint.findUnique({ where: { id: parsed.data.nftMintId } });
  if (!nft) return apiError('NOT_FOUND', 'NFT not found', { requestId });

  const txHash = '0x' + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('');

  const transfer = await db.nftTransfer.create({
    data: {
      nftMintId: nft.id,
      fromAddress: nft.ownerAddress,
      toAddress: parsed.data.toAddress,
      txHash,
      transferType: parsed.data.transferType,
      salePriceEth: parsed.data.salePriceEth,
      blockNumber: Math.floor(Math.random() * 10000000) + 50000000,
    },
  });

  await db.nftMint.update({
    where: { id: nft.id },
    data: {
      ownerAddress: parsed.data.toAddress,
      transferCount: { increment: 1 },
    },
  });

  await db.auditLog.create({
    data: {
      organizationId: auth.user!.organizationId,
      actorId: auth.user!.id,
      actorName: auth.user!.email,
      action: 'nft.transfer',
      targetType: 'NftMint',
      targetId: nft.id,
      targetLabel: `Token #${nft.tokenId} → ${parsed.data.toAddress.slice(0, 10)}...`,
      ip,
      metadata: JSON.stringify({ transferType: parsed.data.transferType, salePriceEth: parsed.data.salePriceEth }),
    },
  }).catch(() => {});

  return apiSuccess(transfer, { requestId }, 201);
}
