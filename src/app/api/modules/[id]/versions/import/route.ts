import { NextRequest } from 'next/server';
import { importVersionSchema } from '@/lib/validation';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';
import { importVersion } from '@/server/modules';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await context.params;
    const input = await parseJson(request, importVersionSchema);
    const version = await importVersion(user, id, input, request);
    return noStoreJson({ version }, { status: 201 });
  });
}
