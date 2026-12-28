import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { StatusPage } from '@/components/status-page';
import { FileLinks } from '@/components/file-links';
import { formatDate, formatDateTime, previewStatusLabels } from '@/lib/labels';
import { resolvePublicShare } from '@/server/modules';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Dokumen Modul',
  robots: { index: false, follow: false }
};

export default async function PublicSharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await resolvePublicShare(token);

  if (!share) {
    return (
      <div className='bg-muted/30 flex min-h-svh items-center justify-center p-4'>
        <StatusPage
          code='404'
          title='Dokumen tidak tersedia'
          description='Link ini tidak ditemukan, sudah dicabut, kedaluwarsa, atau modulnya sedang diarsipkan.'
        />
      </div>
    );
  }

  const { module, version, link } = share;
  const file = version.sourceFile;
  const previewReady = file.mimeType === 'application/pdf' || file.previewStatus === 'READY';

  return (
    <div className='bg-muted/30 min-h-svh'>
      <header className='bg-background border-b'>
        <div className='mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4'>
          <div className='flex items-center gap-3'>
            <div className='bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-xl'>
              <Icons.library className='size-4' />
            </div>
            <div>
              <p className='text-sm font-semibold'>LepKom DMS</p>
              <p className='text-muted-foreground text-xs'>
                Lembaga Pengembangan dan Komputerisasi
              </p>
            </div>
          </div>
          <Badge variant='outline'>Akses publik · hanya baca</Badge>
        </div>
      </header>

      <main className='mx-auto max-w-5xl space-y-6 px-4 py-8'>
        <div>
          <div className='flex flex-wrap items-center gap-2'>
            <Badge variant='secondary'>{module.code}</Badge>
            <Badge variant='outline'>Versi {version.versionNo}</Badge>
            <Badge variant='outline'>Edisi {version.year}</Badge>
            {link.mode === 'LATEST' && <Badge>Versi aktif terbaru</Badge>}
          </div>
          <h1 className='mt-3 text-2xl font-semibold tracking-tight'>{module.title}</h1>
          <p className='text-muted-foreground mt-1 text-sm'>
            {version.title} · diterbitkan {formatDateTime(version.publishedAt)}
            {link.expiresAt ? ` · link berlaku sampai ${formatDate(link.expiresAt)}` : ''}
          </p>
        </div>

        <Card>
          <CardContent className='space-y-3 px-1'>
            <div>
              <p className='text-sm font-medium'>Ringkasan perubahan</p>
              <p className='text-muted-foreground mt-1 text-sm leading-relaxed whitespace-pre-line'>
                {version.changeSummary}
              </p>
            </div>
            <FileLinks file={file} allowDownload={link.allowDownload} publicToken={token} />
          </CardContent>
        </Card>

        <Card className='overflow-hidden'>
          <CardContent className='px-1'>
            <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
              <div>
                <p className='text-sm font-medium'>Pratinjau dokumen</p>
                <p className='text-muted-foreground text-xs'>
                  Pratinjau PDF dihasilkan dari dokumen resmi.{' '}
                  {link.allowDownload
                    ? 'Unduhan file asli diizinkan.'
                    : 'Unduhan file asli tidak diizinkan untuk link ini.'}
                </p>
              </div>
              {!previewReady && (
                <Badge variant={file.previewStatus === 'FAILED' ? 'destructive' : 'outline'}>
                  {previewStatusLabels[file.previewStatus] ?? 'Preview belum tersedia'}
                </Badge>
              )}
            </div>
            {previewReady ? (
              <iframe
                title={`Pratinjau ${module.title}`}
                src={`/api/public/share/${token}/preview`}
                className='bg-muted h-[75vh] w-full rounded-lg border'
              />
            ) : (
              <div className='bg-muted/40 flex h-64 flex-col items-center justify-center gap-2 rounded-lg border text-center'>
                <Icons.clock className='text-muted-foreground size-6' />
                <p className='text-sm font-medium'>Pratinjau PDF belum tersedia</p>
                <p className='text-muted-foreground max-w-md text-xs'>
                  {file.previewStatus === 'FAILED'
                    ? 'Konversi pratinjau gagal. Silakan hubungi pengelola dokumen.'
                    : 'Dokumen sedang diproses. Muat ulang halaman ini beberapa saat lagi.'}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
