import { NextRequest, NextResponse } from 'next/server';
import { requireFileAccessUser } from '@/server/auth/session';
import { getDownloadUrlForUser } from '@/server/file-access';
import { runApi } from '@/server/http';

export async function GET(request: NextRequest, context: { params: Promise<{ fileId: string }> }) {
  return runApi(async () => {
    const user = await requireFileAccessUser(request);
    const { fileId } = await context.params;
    const url = await getDownloadUrlForUser(user, fileId);
    const response = NextResponse.redirect(url, 302);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  });
}
