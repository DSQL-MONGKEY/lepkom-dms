import { NextRequest } from 'next/server';
import { updateWorkItemSchema } from '@/lib/validation';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';
import { updateWorkItem } from '@/server/workspaces';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id, itemId } = await context.params;
    const input = await parseJson(request, updateWorkItemSchema);
    await updateWorkItem(user, id, itemId, input, request);
    return noStoreJson({ ok: true });
  });
}
