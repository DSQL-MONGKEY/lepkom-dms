import { NextRequest } from 'next/server';
import { updateModuleSchema } from '@/lib/validation';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';
import { updateModule } from '@/server/modules';

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await context.params;
    const input = await parseJson(request, updateModuleSchema);
    const updated = await updateModule(user, id, input, request);
    return noStoreJson({ module: updated });
  });
}
