import { NextRequest } from 'next/server';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, runApi } from '@/server/http';
import { cancelWorkspace } from '@/server/workspaces';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await context.params;
    await cancelWorkspace(user, id, request);
    return noStoreJson({ ok: true });
  });
}
