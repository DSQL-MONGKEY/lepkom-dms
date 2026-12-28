import { NextRequest } from 'next/server';
import { acceptInviteSchema } from '@/lib/validation';
import { acceptInvite } from '@/server/auth/service';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';

export async function POST(request: NextRequest) {
  return runApi(async () => {
    assertSameOrigin(request);
    const input = await parseJson(request, acceptInviteSchema);
    await acceptInvite(input.token, input.password, request);
    return noStoreJson({ ok: true });
  });
}
