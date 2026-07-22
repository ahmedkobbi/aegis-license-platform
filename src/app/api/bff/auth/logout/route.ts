import { NextResponse } from 'next/server';

/** BFF logout — clears all auth cookies. */
export async function POST() {
  const response = NextResponse.json({ success: true });

  response.cookies.delete('aegis_access_token');
  response.cookies.delete('aegis_refresh_token');
  response.cookies.delete('csrf-token');

  return response;
}
