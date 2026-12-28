/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */
import PageContainer from '@/components/layout/page-container';
import { FileLinks } from '@/components/file-links';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { formatDate, formatDateTime, shareModeLabels } from '@/lib/labels';
import { isStaff } from '@/server/auth/access';
import { requirePageUser } from '@/server/auth/session';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArchiveModuleButton,
  RevokeShareButton
} from '@/features/modules/components/module-actions';
import { CreateShareDialog } from '@/features/modules/components/create-share-dialog';
import { ImportVersionDialog } from '@/features/modules/components/import-version-dialog';
import { StartRevisionDialog } from '@/features/modules/components/start-revision-dialog';
import { ReleaseGraph } from '@/features/modules/components/release-graph';

export const metadata = { title: 'Detail Modul' };

export default async function ModuleDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const staff = isStaff(user);
  const { id } = await params;

  const moduleRecord = await prisma.module.findUnique({
    where: { id },
    include: {
      createdBy: { select: { name: true } },
      versions: {
        orderBy: { versionNo: 'desc' },
        include: {
          sourceFile: { include: { preview: true } },
          publishedBy: { select: { name: true } }
        }
      },
      workspaces: {
        orderBy: { createdAt: 'desc' },
        include: {
          workItems: { select: { status: true, required: true } },
          candidates: { where: { status: 'READY' }, select: { id: true }, take: 1 }
        }
      },
      shareLinks: {
        orderBy: { createdAt: 'desc' },
        include: {
          version: { select: { versionNo: true, year: true } },
          createdBy: { select: { name: true } }
        }
      }
    }
  });

  if (!moduleRecord) notFound();

  const activeVersion = moduleRecord.versions.find((version) => version.isActive);
  const openWorkspace = moduleRecord.workspaces.find((workspace) => workspace.status === 'OPEN');
  const canMutate = staff && !moduleRecord.archivedAt;

  const graphVersions = moduleRecord.versions.map((version) => ({
    id: version.id,
    versionNo: version.versionNo,
    year: version.year,
    changeSummary: version.changeSummary,
    source: version.source,
    isActive: version.isActive,
    basedOnVersionId: version.basedOnVersionId,
    originWorkspaceId: version.originWorkspaceId,
    publishedAt: version.publishedAt.toISOString(),
    publishedByName: version.publishedBy.name
  }));

  const graphWorkspaces = moduleRecord.workspaces.map((workspace) => {
    const required = workspace.workItems.filter((item) => item.required);
    const approved = required.filter((item) => item.status === 'APPROVED').length;
    const total = required.length;
    const candidateReady = workspace.candidates.length > 0;
    const baseStillActive = workspace.basedOnVersionId === activeVersion?.id;
    return {
      id: workspace.id,
      sequenceNo: workspace.sequenceNo,
      title: workspace.title,
      scope: workspace.scope,
      targetYear: workspace.targetYear,
      status: workspace.status,
      basedOnVersionId: workspace.basedOnVersionId,
      createdAt: workspace.createdAt.toISOString(),
      requiredTotal: total,
      requiredApproved: approved,
      candidateReady,
      baseStillActive,
      mergeReady:
        workspace.status === 'OPEN' &&
        total > 0 &&
        approved === total &&
        candidateReady &&
        baseStillActive
    };
  });

  return (
    <PageContainer
      pageTitle={`${moduleRecord.code} · ${moduleRecord.title}`}
      pageDescription={
        moduleRecord.category ? `Kategori: ${moduleRecord.category}` : 'Modul pembelajaran LepKom'
      }
      pageHeaderAction={
        staff ? (
          <>
            <Button
              variant='outline'
              size='sm'
              render={<Link href={`/dashboard/modules/${moduleRecord.id}/edit`} />}
            >
              <Icons.edit className='size-4' />
              Ubah
            </Button>
            {canMutate && (
              <ImportVersionDialog
                moduleId={moduleRecord.id}
                versions={moduleRecord.versions.map((version) => ({
                  id: version.id,
                  versionNo: version.versionNo,
                  year: version.year,
                  isActive: version.isActive
                }))}
              />
            )}
            {canMutate && !openWorkspace && activeVersion && (
              <StartRevisionDialog
                moduleId={moduleRecord.id}
                activeVersionNo={activeVersion.versionNo}
                activeYear={activeVersion.year}
              />
            )}
            <ArchiveModuleButton
              moduleId={moduleRecord.id}
              archived={Boolean(moduleRecord.archivedAt)}
            />
          </>
        ) : (
          <Button variant='outline' size='sm' render={<Link href='/dashboard/modules' />}>
            <Icons.arrowLeft className='size-4' />
            Kembali
          </Button>
        )
      }
    >
      <div className='space-y-6'>
        {moduleRecord.archivedAt && (
          <div className='bg-muted/60 text-muted-foreground flex items-center gap-2 rounded-xl border px-4 py-3 text-sm'>
            <Icons.archive className='size-4' />
            Modul ini diarsipkan pada {formatDate(moduleRecord.archivedAt)}. Riwayat tetap dapat
            dilihat, tetapi link publik tidak aktif.
          </div>
        )}

        <div className='grid gap-4 lg:grid-cols-3'>
          <Card className='lg:col-span-2'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Icons.info className='size-4' />
                Tentang modul
              </CardTitle>
              <CardDescription>
                Identitas jangka panjang modul; setiap perubahan materi disimpan sebagai versi.
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-4'>
              <p className='text-sm leading-relaxed whitespace-pre-line'>
                {moduleRecord.description || 'Belum ada deskripsi modul.'}
              </p>
              <div className='text-muted-foreground flex flex-wrap gap-x-6 gap-y-2 text-xs'>
                <span>Dibuat oleh {moduleRecord.createdBy.name}</span>
                <span>Dibuat {formatDate(moduleRecord.createdAt)}</span>
                <span>{moduleRecord.versions.length} versi tersimpan</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Icons.circleCheck className='size-4' />
                Versi aktif
              </CardTitle>
              <CardDescription>Versi yang sedang digunakan sebagai acuan revisi.</CardDescription>
            </CardHeader>
            <CardContent>
              {activeVersion ? (
                <div className='space-y-3'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='text-2xl font-semibold'>v{activeVersion.versionNo}</span>
                    <Badge>{activeVersion.year}</Badge>
                    <Badge variant='outline'>
                      {activeVersion.source === 'IMPORT' ? 'Impor arsip' : 'Workspace revisi'}
                    </Badge>
                  </div>
                  <p className='text-muted-foreground text-sm'>{activeVersion.changeSummary}</p>
                  <FileLinks file={activeVersion.sourceFile} />
                  <div className='flex flex-wrap gap-2 pt-1'>
                    <Button
                      variant='outline'
                      size='sm'
                      render={<Link href={`/dashboard/versions/${activeVersion.id}`} />}
                    >
                      <Icons.history className='size-4' />
                      Detail versi
                    </Button>
                  </div>
                </div>
              ) : (
                <div className='space-y-2'>
                  <p className='text-muted-foreground text-sm'>
                    Modul belum memiliki versi aktif. Impor versi awal untuk mulai menggunakan
                    versioning.
                  </p>
                  {canMutate && (
                    <ImportVersionDialog
                      moduleId={moduleRecord.id}
                      versions={moduleRecord.versions.map((version) => ({
                        id: version.id,
                        versionNo: version.versionNo,
                        year: version.year,
                        isActive: version.isActive
                      }))}
                    />
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <section className='space-y-3'>
          <div className='flex flex-wrap items-end justify-between gap-2'>
            <div>
              <h2 className='text-base font-semibold'>Riwayat versi & merge request</h2>
              <p className='text-muted-foreground mt-0.5 text-sm'>
                Setiap versi adalah commit permanen. Revisi berjalan tampil sebagai merge request
                yang bercabang dari versi basisnya.
              </p>
            </div>
          </div>
          <ReleaseGraph
            moduleId={moduleRecord.id}
            versions={graphVersions}
            workspaces={graphWorkspaces}
            canActivate={staff && canMutate}
          />
        </section>

        <Card>
          <CardHeader>
            <CardTitle className='flex items-center gap-2'>
              <Icons.share className='size-4' />
              Link publik
            </CardTitle>
            <CardDescription>
              Link hanya membuka versi terbit. Token lengkap ditampilkan sekali saat dibuat, lalu
              disimpan dalam bentuk hash.
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-3'>
            {staff && canMutate && moduleRecord.versions.length > 0 && (
              <div>
                <CreateShareDialog
                  moduleId={moduleRecord.id}
                  versions={moduleRecord.versions.map((version) => ({
                    id: version.id,
                    versionNo: version.versionNo,
                    year: version.year,
                    isActive: version.isActive
                  }))}
                />
              </div>
            )}
            {moduleRecord.shareLinks.length === 0 ? (
              <p className='text-muted-foreground text-sm'>
                Belum ada link publik untuk modul ini.
              </p>
            ) : (
              moduleRecord.shareLinks.map((link) => {
                const expired = Boolean(link.expiresAt && link.expiresAt.getTime() <= Date.now());
                const inactive = Boolean(link.revokedAt) || expired;
                return (
                  <div
                    key={link.id}
                    className='flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between'
                  >
                    <div className='min-w-0 space-y-1'>
                      <div className='flex flex-wrap items-center gap-2'>
                        <Badge variant={inactive ? 'outline' : 'secondary'}>
                          {link.revokedAt ? 'Dicabut' : expired ? 'Kedaluwarsa' : 'Aktif'}
                        </Badge>
                        <span className='text-sm font-medium'>{shareModeLabels[link.mode]}</span>
                        {link.mode === 'PINNED' && link.version && (
                          <span className='text-muted-foreground text-xs'>
                            v{link.version.versionNo} ({link.version.year})
                          </span>
                        )}
                      </div>
                      <p className='text-muted-foreground text-xs'>
                        Dibuat {formatDateTime(link.createdAt)} oleh {link.createdBy.name} ·{' '}
                        {link.allowDownload ? 'unduhan diizinkan' : 'hanya preview'} ·{' '}
                        {link.expiresAt
                          ? `berlaku s.d. ${formatDate(link.expiresAt)}`
                          : 'tanpa kedaluwarsa'}{' '}
                        · {link.accessCount} kunjungan
                      </p>
                    </div>
                    {staff && !link.revokedAt && <RevokeShareButton shareId={link.id} />}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
