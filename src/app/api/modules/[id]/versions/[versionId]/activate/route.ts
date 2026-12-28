import { NextRequest } from 'next/server';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, runApi } from '@/server/http';
import { activateVersion } from '@/server/modules';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; versionId: string }> }
) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id, versionId } = await context.params;
    const version = await activateVersion(user, id, versionId, request);
    return noStoreJson({ version });
  });
}
