import { NextRequest } from 'next/server';
import { shareSchema } from '@/lib/validation';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';
import { createShareLink } from '@/server/modules';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await context.params;
    const input = await parseJson(request, shareSchema);
    const share = await createShareLink(user, id, input, request);
    return noStoreJson({ share }, { status: 201 });
  });
}
