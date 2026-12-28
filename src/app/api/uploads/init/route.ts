import { NextRequest } from 'next/server';
import { uploadInitSchema } from '@/lib/validation';
import { requireApiUser } from '@/server/auth/session';
import { initUpload } from '@/server/files';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';

export async function POST(request: NextRequest) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const input = await parseJson(request, uploadInitSchema);
    const result = await initUpload(user, input);
    return noStoreJson(result, { status: 201 });
  });
}
