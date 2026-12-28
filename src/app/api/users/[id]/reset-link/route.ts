import { NextRequest } from 'next/server';
import { requireAdmin } from '@/server/auth/access';
import { requireApiUser } from '@/server/auth/session';
import { adminCreateResetLink } from '@/server/auth/service';
import { assertSameOrigin, noStoreJson, runApi } from '@/server/http';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(async () => {
    assertSameOrigin(request);
    const admin = await requireApiUser(request);
    requireAdmin(admin);
    const { id } = await context.params;
    const result = await adminCreateResetLink(admin.id, id, request);
    return noStoreJson(result);
  });
}
