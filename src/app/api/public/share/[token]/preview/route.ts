import { NextRequest, NextResponse } from 'next/server';
import { AppError } from '@/server/errors';
import { getPreviewTargetForFile } from '@/server/file-access';
import { runApi } from '@/server/http';
import { resolvePublicShare } from '@/server/modules';
import { createPresignedGetUrl } from '@/server/storage';

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  return runApi(async () => {
    const { token } = await context.params;
    const share = await resolvePublicShare(token);
    if (!share)
      throw new AppError(404, 'NOT_FOUND', 'Link tidak ditemukan atau sudah tidak berlaku');
    if (share.version.sourceFile.uploadStatus !== 'UPLOADED') {
      throw new AppError(409, 'FILE_NOT_READY', 'Dokumen belum tersedia');
    }
    const target = getPreviewTargetForFile(share.version.sourceFile);
    const url = await createPresignedGetUrl(target.storageKey, {
      filename:
        share.version.sourceFile.mimeType === 'application/pdf'
          ? share.version.sourceFile.filename
          : `${share.version.sourceFile.filename}.pdf`,
      inline: true,
      contentType: 'application/pdf',
      expiresIn: 300
    });
    const response = NextResponse.redirect(url, 302);
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  });
}
