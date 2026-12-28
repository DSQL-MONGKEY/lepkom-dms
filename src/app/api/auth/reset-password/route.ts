import { NextRequest } from 'next/server';
import { resetPasswordSchema } from '@/lib/validation';
import { resetPassword } from '@/server/auth/service';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';

export async function POST(request: NextRequest) {
  return runApi(async () => {
    assertSameOrigin(request);
    const input = await parseJson(request, resetPasswordSchema);
    await resetPassword(input.token, input.password, request);
    return noStoreJson({ ok: true });
  });
}
