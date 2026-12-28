import { NextRequest } from 'next/server';
import { requireApiUser } from '@/server/auth/session';
import { retryPreviewForUser } from '@/server/file-access';
import { assertSameOrigin, noStoreJson, runApi } from '@/server/http';

export async function POST(request: NextRequest, context: { params: Promise<{ fileId: string }> }) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { fileId } = await context.params;
    await retryPreviewForUser(user, fileId);
    return noStoreJson({ ok: true });
  });
}
