import { NextRequest } from 'next/server';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, runApi } from '@/server/http';
import { revokeShareLink } from '@/server/modules';

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await context.params;
    const link = await revokeShareLink(user, id, request);
    return noStoreJson({ id: link.id, revokedAt: link.revokedAt });
  });
}
