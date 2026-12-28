import { NextRequest } from 'next/server';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, runApi } from '@/server/http';
import { publishWorkspace } from '@/server/workspaces';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await context.params;
    const version = await publishWorkspace(user, id, request);
    return noStoreJson({ version });
  });
}
