import { NextRequest } from 'next/server';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, runApi } from '@/server/http';
import { removeWorkspaceMember } from '@/server/workspaces';

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id, memberId } = await context.params;
    await removeWorkspaceMember(user, id, memberId, request);
    return noStoreJson({ ok: true });
  });
}
