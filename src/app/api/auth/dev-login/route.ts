import { NextRequest } from 'next/server';
import { devLoginSchema } from '@/lib/validation';
import { devLogin } from '@/server/auth/service';
import { setRefreshCookie } from '@/server/auth/session';
import {
  assertSameOrigin,
  getClientIp,
  getUserAgent,
  noStoreJson,
  parseJson,
  runApi
} from '@/server/http';
import { isDevLoginEnabled } from '@/lib/env';
import { AppError } from '@/server/errors';

export async function POST(request: NextRequest) {
  return runApi(async () => {
    if (!isDevLoginEnabled()) {
      throw new AppError(404, 'NOT_FOUND', 'Fitur tidak tersedia');
    }
    assertSameOrigin(request);
    const input = await parseJson(request, devLoginSchema);
    const result = await devLogin(
      input.userId,
      { ip: getClientIp(request), userAgent: getUserAgent(request) },
      request
    );

    const response = noStoreJson({
      user: result.user,
      accessToken: result.accessToken
    });
    setRefreshCookie(response, result.refreshToken, result.refreshExpiresAt);
    return response;
  });
}
