/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */
import PageContainer from '@/components/layout/page-container';
import { FileLinks } from '@/components/file-links';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { formatDateTime } from '@/lib/labels';
import { requirePageUser } from '@/server/auth/session';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const metadata = { title: 'Detail Versi' };

export default async function VersionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser();
  const { id } = await params;
  const version = await prisma.moduleVersion.findUnique({
    where: { id },
    include: {
      module: true,
      publishedBy: { select: { name: true } },
      basedOnVersion: { select: { id: true, versionNo: true, year: true } },
      originWorkspace: {
        select: {
          id: true,
          title: true,
          status: true,
          targetYear: true,
          scope: true,
          _count: { select: { workItems: true } }
        }
      },
      sourceFile: { include: { preview: true } }
    }
  });
  if (!version) notFound();

  const file = version.sourceFile;
  const canPreview = file.mimeType === 'application/pdf' || file.previewStatus === 'READY';

  return (
    <PageContainer
      pageTitle={`${version.module.code} · Versi ${version.versionNo} (${version.year})`}
      pageDescription={`${version.title} · diterbitkan ${formatDateTime(version.publishedAt)} oleh ${version.publishedBy.name}`}
      pageHeaderAction={
        <Button
          variant='outline'
          size='sm'
          render={<Link href={`/dashboard/modules/${version.moduleId}`} />}
        >
          <Icons.arrowLeft className='size-4' />
          Kembali ke modul
        </Button>
      }
    >
      <div className='space-y-6'>
        <div className='flex flex-wrap items-center gap-2'>
          {version.isActive ? (
            <Badge>Sedang digunakan</Badge>
          ) : (
            <Badge variant='outline'>Arsip</Badge>
          )}
          <Badge variant='secondary'>
            {version.source === 'IMPORT' ? 'Impor arsip' : 'Workspace revisi'}
          </Badge>
          {version.basedOnVersion && (
            <Badge variant='outline'>
              Berbasis v{version.basedOnVersion.versionNo} ({version.basedOnVersion.year})
            </Badge>
          )}
        </div>

        <div className='grid gap-4 lg:grid-cols-3'>
          <Card className='lg:col-span-2'>
            <CardHeader>
              <CardTitle>Ringkasan perubahan</CardTitle>
              <CardDescription>
                Catatan yang menjadi bagian permanen dari versi ini.
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-5'>
              <p className='text-sm leading-relaxed whitespace-pre-line'>{version.changeSummary}</p>
              <div>
                <p className='mb-2 text-sm font-medium'>Dokumen versi</p>
                <FileLinks file={file} />
              </div>
              {version.originWorkspace && (
                <div className='bg-muted/40 rounded-xl border p-4'>
                  <p className='flex items-center gap-2 text-sm font-medium'>
                    <Icons.workspace className='size-4' />
                    Jejak revisi
                  </p>
                  <p className='text-muted-foreground mt-1 text-sm'>
                    {version.originWorkspace.title} · {version.originWorkspace._count.workItems}{' '}
                    item pekerjaan · target {version.originWorkspace.targetYear}
                  </p>
                  <p className='text-muted-foreground mt-2 line-clamp-3 text-xs whitespace-pre-line'>
                    {version.originWorkspace.scope}
                  </p>
                  <Button
                    variant='outline'
                    size='sm'
                    className='mt-3'
                    render={<Link href={`/dashboard/workspaces/${version.originWorkspace.id}`} />}
                  >
                    Lihat riwayat fase perubahan
                    <Icons.arrowRight className='size-4' />
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Metadata</CardTitle>
            </CardHeader>
            <CardContent className='space-y-3 text-sm'>
              <div className='flex justify-between gap-3'>
                <span className='text-muted-foreground'>Kode modul</span>
                <span className='font-mono'>{version.module.code}</span>
              </div>
              <div className='flex justify-between gap-3'>
                <span className='text-muted-foreground'>Versi</span>
                <span>v{version.versionNo}</span>
              </div>
              <div className='flex justify-between gap-3'>
                <span className='text-muted-foreground'>Tahun edisi</span>
                <span>{version.year}</span>
              </div>
              <div className='flex justify-between gap-3'>
                <span className='text-muted-foreground'>Sumber</span>
                <span>{version.source === 'IMPORT' ? 'Impor arsip' : 'Workspace revisi'}</span>
              </div>
              <div className='flex justify-between gap-3'>
                <span className='text-muted-foreground'>Diterbitkan</span>
                <span className='text-right'>{formatDateTime(version.publishedAt)}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        {canPreview && (
          <Card className='overflow-hidden'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Icons.page className='size-4' />
                Pratinjau PDF
              </CardTitle>
              <CardDescription>
                Pratinjau dihasilkan dari dokumen asli; file asli tetap menjadi acuan resmi.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <iframe
                title={`Pratinjau ${file.filename}`}
                src={`/api/files/${file.id}/preview`}
                className='bg-muted h-[70vh] w-full rounded-lg border'
              />
            </CardContent>
          </Card>
        )}
      </div>
    </PageContainer>
  );
}
