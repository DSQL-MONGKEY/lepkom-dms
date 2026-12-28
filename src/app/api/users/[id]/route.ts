import { NextRequest } from 'next/server';
import { updateUserSchema } from '@/lib/validation';
import { requireAdmin } from '@/server/auth/access';
import { requireApiUser } from '@/server/auth/session';
import { updateUser } from '@/server/auth/service';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(async () => {
    assertSameOrigin(request);
    const admin = await requireApiUser(request);
    requireAdmin(admin);
    const { id } = await context.params;
    const input = await parseJson(request, updateUserSchema);
    const user = await updateUser(admin.id, id, input, request);
    return noStoreJson({ user });
  });
}
