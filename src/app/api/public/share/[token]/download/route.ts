import { NextRequest, NextResponse } from 'next/server';
import { AppError } from '@/server/errors';
import { runApi } from '@/server/http';
import { resolvePublicShare } from '@/server/modules';
import { createPresignedGetUrl } from '@/server/storage';

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  return runApi(async () => {
    const { token } = await context.params;
    const share = await resolvePublicShare(token);
    if (!share)
      throw new AppError(404, 'NOT_FOUND', 'Link tidak ditemukan atau sudah tidak berlaku');
    if (!share.link.allowDownload)
      throw new AppError(403, 'DOWNLOAD_DISABLED', 'Unduhan tidak diizinkan untuk link ini');
    const file = share.version.sourceFile;
    if (file.uploadStatus !== 'UPLOADED')
      throw new AppError(409, 'FILE_NOT_READY', 'Dokumen belum tersedia');

    const url = await createPresignedGetUrl(file.storageKey, {
      filename: file.filename,
      inline: false,
      contentType: file.mimeType,
      expiresIn: 300
    });
    const response = NextResponse.redirect(url, 302);
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  });
}
