import { NextRequest } from 'next/server';
import { createWorkItemSchema } from '@/lib/validation';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';
import { createWorkItem } from '@/server/workspaces';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await context.params;
    const input = await parseJson(request, createWorkItemSchema);
    const item = await createWorkItem(user, id, input, request);
    return noStoreJson({ item }, { status: 201 });
  });
}
