import { NextRequest } from 'next/server';
import { moduleSchema } from '@/lib/validation';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';
import { createModule } from '@/server/modules';

export async function POST(request: NextRequest) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const input = await parseJson(request, moduleSchema);
    const created = await createModule(user, input, request);
    return noStoreJson({ module: created }, { status: 201 });
  });
}
