import { NextRequest } from 'next/server';
import { createCandidateSchema } from '@/lib/validation';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';
import { createReleaseCandidate } from '@/server/workspaces';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await context.params;
    const input = await parseJson(request, createCandidateSchema);
    const candidate = await createReleaseCandidate(user, id, input, request);
    return noStoreJson({ candidate }, { status: 201 });
  });
}
