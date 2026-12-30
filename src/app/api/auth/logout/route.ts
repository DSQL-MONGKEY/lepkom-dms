import { NextRequest } from 'next/server';
import { isDevLoginEnabled } from '@/lib/env';
import { clearRefreshCookie, REFRESH_COOKIE, revokeSessionByToken } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, runApi } from '@/server/http';

export async function POST(request: NextRequest) {
  return runApi(async () => {
    assertSameOrigin(request);
    const token = request.cookies.get(REFRESH_COOKIE)?.value;
    await revokeSessionByToken(token);
    const response = noStoreJson({
      ok: true,
      redirectTo: isDevLoginEnabled() ? '/dev-login' : '/login'
    });
    clearRefreshCookie(response);
    return response;
  });
}
