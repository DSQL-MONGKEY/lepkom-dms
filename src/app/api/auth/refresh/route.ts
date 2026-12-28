import { NextRequest } from 'next/server';
import { REFRESH_COOKIE } from '@/server/auth/session';
import { refreshAccessToken } from '@/server/auth/service';
import { assertSameOrigin, noStoreJson, runApi } from '@/server/http';

export async function POST(request: NextRequest) {
  return runApi(async () => {
    assertSameOrigin(request);
    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
    const result = await refreshAccessToken(refreshToken);
    return noStoreJson(result);
  });
}
