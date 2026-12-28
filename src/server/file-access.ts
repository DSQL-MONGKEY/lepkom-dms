import 'server-only';
import { prisma } from '@/lib/db';
import { AppError } from './errors';
import { getWorkspaceAccess } from './auth/access';
import type { AuthUser } from './auth/session';
import { createPresignedGetUrl } from './storage';
import { previewFileIdFor } from './files';
import type { FileObject } from '@/generated/prisma/client';

const fileWithPreview = { preview: true } as const;

type FileWithPreview = FileObject & { preview: FileObject | null };

function previewTarget(file: FileWithPreview): FileWithPreview | FileObject {
  const previewId = previewFileIdFor(file);
  if (previewId === file.id) return file;
  if (file.preview && file.preview.uploadStatus === 'UPLOADED') return file.preview;
  if (file.previewStatus === 'FAILED') {
    throw new AppError(
      409,
      'PREVIEW_FAILED',
      'Preview PDF gagal dibuat. Unduh file asli atau minta pembuatan ulang preview.'
    );
  }
  if (file.previewStatus === 'PENDING' || file.previewStatus === 'PROCESSING') {
    throw new AppError(
      409,
      'PREVIEW_NOT_READY',
      'Preview PDF masih diproses. Coba lagi beberapa saat lagi.'
    );
  }
  throw new AppError(409, 'PREVIEW_UNAVAILABLE', 'Preview PDF tidak tersedia untuk file ini');
}

export async function getAuthorizedSourceFile(user: AuthUser, fileId: string) {
  let file = await prisma.fileObject.findUnique({
    where: { id: fileId },
    include: {
      preview: true,
      submission: { include: { workItem: true } },
      candidate: { include: { workspace: true } },
      version: { include: { module: true } },
      sourceForPreview: { include: { preview: true } }
    }
  });
  if (!file) throw new AppError(404, 'NOT_FOUND', 'File tidak ditemukan');

  if (file.purpose === 'PREVIEW' && file.sourceForPreview) {
    const sourceId = file.sourceForPreview.id;
    file = await prisma.fileObject.findUnique({
      where: { id: sourceId },
      include: {
        preview: true,
        submission: { include: { workItem: true } },
        candidate: { include: { workspace: true } },
        version: { include: { module: true } },
        sourceForPreview: { include: { preview: true } }
      }
    });
    if (!file) throw new AppError(404, 'NOT_FOUND', 'File tidak ditemukan');
  }

  let authorized = false;
  if (file.version) {
    authorized = true;
  } else if (file.submission) {
    const workspaceId = file.submission.workItem.workspaceId;
    try {
      const access = await getWorkspaceAccess(user, workspaceId);
      authorized = access.canView;
    } catch {
      authorized = false;
    }
  } else if (file.candidate) {
    try {
      const access = await getWorkspaceAccess(user, file.candidate.workspaceId);
      authorized = access.canView;
    } catch {
      authorized = false;
    }
  }

  if (!authorized) throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki akses ke file ini');
  return file;
}

export async function getPreviewUrlForUser(user: AuthUser, fileId: string) {
  const file = await getAuthorizedSourceFile(user, fileId);
  if (file.uploadStatus !== 'UPLOADED')
    throw new AppError(409, 'FILE_NOT_READY', 'File belum selesai diunggah');
  const target = previewTarget(file as FileWithPreview);
  return createPresignedGetUrl(target.storageKey, {
    filename:
      target.mimeType === 'application/pdf' && file.mimeType === 'application/pdf'
        ? file.filename
        : `${file.filename}.pdf`,
    inline: true,
    contentType: 'application/pdf',
    expiresIn: 300
  });
}

export async function getDownloadUrlForUser(user: AuthUser, fileId: string) {
  const file = await getAuthorizedSourceFile(user, fileId);
  if (file.uploadStatus !== 'UPLOADED')
    throw new AppError(409, 'FILE_NOT_READY', 'File belum selesai diunggah');
  return createPresignedGetUrl(file.storageKey, {
    filename: file.filename,
    inline: false,
    contentType: file.mimeType,
    expiresIn: 300
  });
}

export function getPreviewTargetForFile(file: FileWithPreview): FileWithPreview | FileObject {
  return previewTarget(file);
}

export async function retryPreviewForUser(user: AuthUser, fileId: string) {
  const file = await getAuthorizedSourceFile(user, fileId);
  if (file.mimeType === 'application/pdf') {
    throw new AppError(409, 'NO_PREVIEW_NEEDED', 'File PDF tidak membutuhkan konversi preview');
  }
  if (
    file.previewStatus === 'READY' ||
    file.previewStatus === 'PENDING' ||
    file.previewStatus === 'PROCESSING'
  ) {
    throw new AppError(409, 'INVALID_STATE', 'Preview sedang diproses atau sudah tersedia');
  }
  await prisma.fileObject.update({
    where: { id: file.id },
    data: { previewStatus: 'PENDING', previewError: null, previewAttempts: 0 }
  });
}

export { fileWithPreview };
