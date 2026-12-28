import { NextRequest } from 'next/server';
import { forgotPasswordSchema } from '@/lib/validation';
import { requestPasswordReset } from '@/server/auth/service';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';

export async function POST(request: NextRequest) {
  return runApi(async () => {
    assertSameOrigin(request);
    const input = await parseJson(request, forgotPasswordSchema);
    await requestPasswordReset(input.email);
    return noStoreJson({
      ok: true,
      message: 'Bila email terdaftar, tautan reset password telah dikirim.'
    });
  });
}
