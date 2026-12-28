import { NextRequest } from 'next/server';
import { createInviteSchema } from '@/lib/validation';
import { requireApiUser } from '@/server/auth/session';
import { requireAdmin } from '@/server/auth/access';
import { createInvite } from '@/server/auth/service';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';

export async function POST(request: NextRequest) {
  return runApi(async () => {
    assertSameOrigin(request);
    const admin = await requireApiUser(request);
    requireAdmin(admin);
    const input = await parseJson(request, createInviteSchema);
    const result = await createInvite(admin.id, input, request);
    return noStoreJson(result, { status: 201 });
  });
}
