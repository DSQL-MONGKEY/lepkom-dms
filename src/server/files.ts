import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import JSZip from 'jszip';
import { prisma } from '@/lib/db';
import { getEnv, getMaxUploadBytes } from '@/lib/env';
import { AppError, assertAllowed } from './errors';
import { headObject, getObjectBuffer, createPresignedPutUrl } from './storage';
import type { AuthUser } from './auth/session';
import type { FilePurpose } from '@/generated/prisma/enums';

export type UploadPurpose = Extract<FilePurpose, 'SUBMISSION' | 'RELEASE_CANDIDATE' | 'VERSION'>;

export type UploadInitInput = {
  filename: string;
  sizeBytes: number;
  purpose: UploadPurpose;
};

const PURPOSE_EXTENSIONS: Record<UploadPurpose, string[]> = {
  SUBMISSION: ['.docx', '.pdf'],
  RELEASE_CANDIDATE: ['.docx', '.pdf'],
  VERSION: ['.docx', '.doc', '.pdf']
};

const MIME_BY_EXTENSION: Record<string, string> = {
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.pdf': 'application/pdf'
};

export function normalizedExtension(filename: string) {
  return path.extname(filename).toLowerCase();
}

export function mimeForFilename(filename: string) {
  return MIME_BY_EXTENSION[normalizedExtension(filename)] ?? 'application/octet-stream';
}

function sanitizeFilename(filename: string) {
  const base = path.basename(filename).replace(/[^\p{L}\p{N}._() -]+/gu, '_');
  return base.slice(0, 180) || 'dokumen';
}

function validatePurposeExtension(purpose: UploadPurpose, filename: string) {
  const ext = normalizedExtension(filename);
  if (!PURPOSE_EXTENSIONS[purpose].includes(ext)) {
    throw new AppError(
      422,
      'INVALID_FILE_TYPE',
      `Tipe file tidak diizinkan untuk ${purpose.toLowerCase()}. Gunakan: ${PURPOSE_EXTENSIONS[purpose].join(', ')}`
    );
  }
  return ext;
}

export async function initUpload(user: AuthUser, input: UploadInitInput) {
  const sizeLimit = getMaxUploadBytes();
  if (input.sizeBytes <= 0) throw new AppError(422, 'EMPTY_FILE', 'Ukuran file tidak valid');
  if (input.sizeBytes > sizeLimit) {
    throw new AppError(
      413,
      'FILE_TOO_LARGE',
      `Ukuran file melebihi batas ${getEnv().MAX_UPLOAD_MB} MB`
    );
  }

  const ext = validatePurposeExtension(input.purpose, input.filename);
  const contentType = MIME_BY_EXTENSION[ext];
  const safeName = sanitizeFilename(input.filename);
  const storageKey = `uploads/${input.purpose.toLowerCase()}/${user.id}/${randomUUID()}${ext}`;

  const file = await prisma.fileObject.create({
    data: {
      storageKey,
      filename: safeName,
      mimeType: contentType,
      sizeBytes: input.sizeBytes,
      purpose: input.purpose,
      uploadedById: user.id
    }
  });

  const uploadUrl = await createPresignedPutUrl(storageKey, contentType);

  return {
    fileId: file.id,
    uploadUrl,
    headers: { 'Content-Type': contentType },
    maxBytes: sizeLimit
  };
}

async function validateUploadedBytes(buffer: Buffer, ext: string) {
  if (ext === '.pdf') {
    if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
      throw new AppError(422, 'INVALID_PDF', 'File bukan PDF yang valid');
    }
    return;
  }

  if (ext === '.doc') {
    const oleMagic = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    if (!buffer.subarray(0, 8).equals(oleMagic)) {
      throw new AppError(422, 'INVALID_DOC', 'File bukan dokumen Word .doc yang valid');
    }
    return;
  }

  if (ext === '.docx') {
    if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new AppError(422, 'INVALID_DOCX', 'File bukan dokumen .docx yang valid');
    }
    try {
      const zip = await JSZip.loadAsync(buffer, { checkCRC32: false });
      if (!zip.file('word/document.xml')) {
        throw new Error('word/document.xml tidak ditemukan');
      }
    } catch {
      throw new AppError(422, 'INVALID_DOCX', 'Struktur dokumen .docx tidak valid');
    }
  }
}

export async function finalizeUpload(fileId: string, user: AuthUser) {
  const file = await prisma.fileObject.findUnique({ where: { id: fileId } });
  if (!file) throw new AppError(404, 'NOT_FOUND', 'File tidak ditemukan');
  assertAllowed(file.uploadedById === user.id, 'File ini bukan milik Anda');
  if (file.purpose === 'PREVIEW')
    throw new AppError(400, 'INVALID_FILE', 'File preview tidak dapat diunggah langsung');
  if (file.uploadStatus === 'UPLOADED') return file;
  if (file.uploadStatus === 'FAILED')
    throw new AppError(409, 'UPLOAD_FAILED', 'Upload sebelumnya gagal; mulai ulang upload');

  const ext = validatePurposeExtension(file.purpose as UploadPurpose, file.filename);
  let buffer: Buffer;
  try {
    const head = await headObject(file.storageKey);
    if (!head.ContentLength || head.ContentLength <= 0) {
      throw new AppError(422, 'EMPTY_FILE', 'File kosong');
    }
    if (head.ContentLength > getMaxUploadBytes()) {
      throw new AppError(413, 'FILE_TOO_LARGE', 'Ukuran file melebihi batas');
    }
    buffer = await getObjectBuffer(file.storageKey);
  } catch (error) {
    if (error instanceof AppError) throw error;
    await prisma.fileObject.update({
      where: { id: file.id },
      data: { uploadStatus: 'FAILED' }
    });
    throw new AppError(422, 'UPLOAD_INCOMPLETE', 'File belum selesai diunggah ke storage');
  }

  if (buffer.length > getMaxUploadBytes()) {
    throw new AppError(413, 'FILE_TOO_LARGE', 'Ukuran file melebihi batas');
  }

  try {
    await validateUploadedBytes(buffer, ext);
  } catch (error) {
    await prisma.fileObject.update({
      where: { id: file.id },
      data: { uploadStatus: 'FAILED' }
    });
    throw error;
  }

  const needsPreview = (ext === '.docx' || ext === '.doc') && getEnv().DOCX_PREVIEW_ENABLED;
  const sha256 = createHash('sha256').update(buffer).digest('hex');

  return prisma.fileObject.update({
    where: { id: file.id },
    data: {
      uploadStatus: 'UPLOADED',
      uploadedAt: new Date(),
      sizeBytes: buffer.length,
      mimeType: MIME_BY_EXTENSION[ext],
      sha256,
      previewStatus: needsPreview ? 'PENDING' : 'NOT_APPLICABLE'
    }
  });
}

export async function attachableFile(fileId: string, user: AuthUser, purposes: UploadPurpose[]) {
  const file = await finalizeUpload(fileId, user);
  if (!purposes.includes(file.purpose as UploadPurpose)) {
    throw new AppError(422, 'INVALID_FILE_PURPOSE', 'File ini tidak sesuai untuk aksi tersebut');
  }

  const usage = await prisma.fileObject.findUnique({
    where: { id: file.id },
    select: {
      submission: { select: { id: true } },
      candidate: { select: { id: true } },
      version: { select: { id: true } }
    }
  });
  if (usage?.submission || usage?.candidate || usage?.version) {
    throw new AppError(409, 'FILE_ALREADY_USED', 'File ini sudah dipakai pada data lain');
  }
  return file;
}

export function previewFileIdFor(file: { id: string; previewId: string | null; mimeType: string }) {
  if (file.previewId) return file.previewId;
  if (file.mimeType === 'application/pdf') return file.id;
  return null;
}
