import 'dotenv/config';
import { createHash } from 'node:crypto';
import { prisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { getObjectBuffer, putObjectBuffer, ensureBucketReady } from '@/server/storage';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function convertToPdf(buffer: Buffer, filename: string, mimeType: string): Promise<Buffer> {
  const env = getEnv();
  const form = new FormData();
  const bytes = new Uint8Array(buffer);
  form.append('files', new Blob([bytes], { type: mimeType }), filename);

  const response = await fetch(
    `${env.GOTENBERG_URL.replace(/\/$/, '')}/forms/libreoffice/convert`,
    {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(120_000)
    }
  );

  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 500);
    throw new Error(`Gotenberg gagal (${response.status}): ${detail}`);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('pdf')) {
    throw new Error(`Gotenberg mengembalikan tipe tidak terduga: ${contentType}`);
  }

  return Buffer.from(await response.arrayBuffer());
}

async function processPreviewJob(fileId: string) {
  const file = await prisma.fileObject.findUnique({ where: { id: fileId } });
  if (!file) return;

  try {
    const source = await getObjectBuffer(file.storageKey);
    const pdf = await convertToPdf(source, file.filename, file.mimeType);
    const previewKey = `previews/${file.id}.pdf`;
    await putObjectBuffer(previewKey, pdf, 'application/pdf');

    const previewFilename = file.filename.replace(/\.(docx?|DOCX?)$/, '') + '.pdf';
    const sha256 = createHash('sha256').update(pdf).digest('hex');

    await prisma.$transaction(async (tx) => {
      const preview = await tx.fileObject.upsert({
        where: { storageKey: previewKey },
        create: {
          storageKey: previewKey,
          filename: previewFilename,
          mimeType: 'application/pdf',
          sizeBytes: pdf.length,
          sha256,
          uploadStatus: 'UPLOADED',
          purpose: 'PREVIEW',
          previewStatus: 'NOT_APPLICABLE',
          uploadedById: file.uploadedById,
          uploadedAt: new Date()
        },
        update: {
          sizeBytes: pdf.length,
          sha256,
          uploadStatus: 'UPLOADED',
          uploadedAt: new Date()
        }
      });

      await tx.fileObject.update({
        where: { id: file.id },
        data: {
          previewId: preview.id,
          previewStatus: 'READY',
          previewError: null,
          previewAttempts: { increment: 1 }
        }
      });
    });
    console.warn(`[worker] preview siap untuk file ${file.id}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[worker] preview gagal untuk file ${file.id}: ${message}`);
    await prisma.fileObject
      .update({
        where: { id: file.id },
        data: {
          previewStatus: 'FAILED',
          previewError: message.slice(0, 1000),
          previewAttempts: { increment: 1 }
        }
      })
      .catch(() => undefined);
  }
}

async function loop(signal: { stopped: boolean }) {
  await ensureBucketReady();
  await prisma.fileObject.updateMany({
    where: { previewStatus: 'PROCESSING' },
    data: { previewStatus: 'PENDING' }
  });
  console.warn('[worker] berjalan; menunggu job preview dokumen');

  while (!signal.stopped) {
    const job = await prisma.fileObject.findFirst({
      where: {
        previewStatus: 'PENDING',
        uploadStatus: 'UPLOADED',
        purpose: { in: ['SUBMISSION', 'RELEASE_CANDIDATE', 'VERSION'] }
      },
      orderBy: { createdAt: 'asc' }
    });

    if (!job) {
      await sleep(2000);
      continue;
    }

    const claimed = await prisma.fileObject.updateMany({
      where: { id: job.id, previewStatus: 'PENDING' },
      data: { previewStatus: 'PROCESSING' }
    });
    if (claimed.count === 0) continue;
    await processPreviewJob(job.id);
  }
}

const signal = { stopped: false };
process.on('SIGINT', () => {
  signal.stopped = true;
});
process.on('SIGTERM', () => {
  signal.stopped = true;
});

loop(signal)
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('[worker] fatal', error);
    await prisma.$disconnect();
    process.exit(1);
  });
