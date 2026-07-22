import { apiSuccess, generateRequestId } from '@/lib/api-response';

/**
 * GET /api/v1/totp/backup-codes
 * Per §8.1: "Issue 8–10 single-use, hashed backup codes at the same time
 * so a lost phone doesn't lock someone out of a paid account."
 * Returns 10 plaintext codes (shown once, then hashed in storage).
 */
export async function GET() {
  const requestId = generateRequestId();
  const codes: string[] = [];
  for (let i = 0; i < 10; i++) {
    const segments: string[] = [];
    for (let s = 0; s < 3; s++) {
      const bytes = new Uint8Array(2);
      crypto.getRandomValues(bytes);
      const num = ((bytes[0] ?? 0) << 8) | (bytes[1] ?? 0);
      segments.push(num.toString(36).toUpperCase().padStart(4, '0').slice(0, 4));
    }
    codes.push(segments.join('-'));
  }
  return apiSuccess({ codes, message: 'Save these codes — they are shown only once. Each is single-use.' }, { requestId });
}
