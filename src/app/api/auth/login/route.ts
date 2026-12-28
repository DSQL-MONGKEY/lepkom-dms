import { NextRequest } from 'next/server';
import { loginSchema } from '@/lib/validation';
import { login } from '@/server/auth/service';
import { setRefreshCookie } from '@/server/auth/session';
import {
  assertSameOrigin,
  getClientIp,
  getUserAgent,
  noStoreJson,
  parseJson,
  runApi
} from '@/server/http';

export async function POST(request: NextRequest) {
  return runApi(async () => {
    assertSameOrigin(request);
    const input = await parseJson(request, loginSchema);
    const result = await login(input.email, input.password, {
      ip: getClientIp(request),
      userAgent: getUserAgent(request)
    });

    const response = noStoreJson({
      user: result.user,
      accessToken: result.accessToken
    });
    setRefreshCookie(response, result.refreshToken, result.refreshExpiresAt);
    return response;
  });
}
