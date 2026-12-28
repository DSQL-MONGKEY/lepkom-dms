import { NextRequest } from 'next/server';
import { createSubmissionSchema } from '@/lib/validation';
import { requireApiUser } from '@/server/auth/session';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';
import { createSubmission } from '@/server/workspaces';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id, itemId } = await context.params;
    const input = await parseJson(request, createSubmissionSchema);
    const submission = await createSubmission(user, id, itemId, input, request);
    return noStoreJson({ submission }, { status: 201 });
  });
}
