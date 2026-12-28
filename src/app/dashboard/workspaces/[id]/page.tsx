/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */
import PageContainer from '@/components/layout/page-container';
import { FileLinks } from '@/components/file-links';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import {
  formatDate,
  formatDateTime,
  roleLabels,
  workItemKindLabels,
  workItemStatusLabels,
  workItemStatusTone,
  workspaceRoleLabels,
  workspaceStatusLabels,
  workspaceStatusTone
} from '@/lib/labels';
import { getWorkspaceAccess, isStaff } from '@/server/auth/access';
import { requirePageUser } from '@/server/auth/session';
import { AppError } from '@/server/errors';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ForbiddenState } from '@/components/status-states';
import {
  AddMemberDialog,
  RemoveMemberButton
} from '@/features/workspaces/components/workspace-team-dialogs';
import { AddWorkItemDialog } from '@/features/workspaces/components/add-work-item-dialog';
import { ReviewSubmissionDialog } from '@/features/workspaces/components/review-submission-dialog';
import {
  CancelWorkspaceButton,
  PublishWorkspaceButton,
  UploadCandidateDialog
} from '@/features/workspaces/components/workspace-finalization';

export const metadata = { title: 'Merge Request' };

const candidateStatusLabels: Record<string, string> = {
  READY: 'Siap di-merge',
  PUBLISHED: 'Sudah digabung',
  SUPERSEDED: 'Digantikan'
};

export default async function WorkspaceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;

  let forbidden = false;
  try {
    const access = await getWorkspaceAccess(user, id);
    forbidden = !access.canView;
  } catch (error) {
    if (error instanceof AppError && error.status === 404) notFound();
    if (error instanceof AppError && error.status === 403) forbidden = true;
    else throw error;
  }
  if (forbidden) {
    return (
      <div className='flex flex-1 items-center justify-center p-6'>
        <ForbiddenState />
      </div>
    );
  }

  const workspace = await prisma.revisionWorkspace.findUnique({
    where: { id },
    include: {
      module: { include: { _count: { select: { versions: true } } } },
      basedOnVersion: true,
      createdBy: { select: { name: true } },
      publishedVersion: { select: { id: true, versionNo: true, year: true } },
      members: {
        include: { user: { select: { id: true, name: true, email: true, role: true } } },
        orderBy: { createdAt: 'asc' }
      },
      workItems: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        include: {
          assignee: { select: { id: true, name: true } },
          submissions: {
            orderBy: { versionNo: 'desc' },
            include: {
              uploadedBy: { select: { id: true, name: true } },
              sourceFile: { include: { preview: true } },
              reviews: {
                orderBy: { createdAt: 'desc' },
                include: { reviewer: { select: { name: true } } }
              }
            }
          }
        }
      },
      candidates: {
        orderBy: { createdAt: 'desc' },
        include: {
          createdBy: { select: { name: true } },
          sourceFile: { include: { preview: true } }
        }
      }
    }
  });
  if (!workspace) notFound();

  const myMembership = workspace.members.find((member) => member.userId === user.id);
  const staff = isStaff(user);
  const isOpen = workspace.status === 'OPEN';
  const canManage = isOpen && (myMembership?.role === 'LEAD' || user.role === 'ADMIN');
  const activeUsers = canManage
    ? await prisma.user.findMany({
        where: { status: 'ACTIVE' },
        select: { id: true, name: true, email: true, role: true },
        orderBy: { name: 'asc' }
      })
    : [];

  const requiredItems = workspace.workItems.filter((item) => item.required);
  const requiredApproved = requiredItems.filter((item) => item.status === 'APPROVED').length;
  const allRequiredApproved = requiredItems.length > 0 && requiredApproved === requiredItems.length;
  const readyCandidate = workspace.candidates.find((candidate) => candidate.status === 'READY');
  const baseStillActive = workspace.status === 'OPEN' && workspace.basedOnVersion.isActive;
  const nextVersionNo = workspace.module._count.versions + 1;
  const memberOptions = workspace.members.map((member) => ({
    id: member.userId,
    name: member.user.name,
    role: workspaceRoleLabels[member.role] ?? member.role
  }));

  const commits = workspace.workItems
    .flatMap((item) =>
      item.submissions
        .filter((submission) => submission.status === 'APPROVED')
        .map((submission) => ({
          ...submission,
          itemTitle: item.title,
          approvedBy: submission.reviews.find((review) => review.decision === 'APPROVED')?.reviewer
            .name
        }))
    )
    .sort(
      (a, b) =>
        new Date(b.reviewedAt ?? b.createdAt).getTime() -
        new Date(a.reviewedAt ?? a.createdAt).getTime()
    );

  function canReview(uploaderId: string) {
    if (!isOpen || !staff || uploaderId === user.id) return false;
    return (
      user.role === 'ADMIN' || myMembership?.role === 'LEAD' || myMembership?.role === 'REVIEWER'
    );
  }

  const checks = [
    {
      label: 'Item wajib disetujui',
      detail:
        requiredItems.length === 0
          ? 'Belum ada item wajib'
          : `${requiredApproved}/${requiredItems.length} item disetujui`,
      ok: allRequiredApproved
    },
    {
      label: 'File final siap',
      detail: readyCandidate ? 'Kandidat rilis tersedia' : 'Belum diunggah',
      ok: Boolean(readyCandidate)
    },
    {
      label: 'Versi basis masih aktif',
      detail: baseStillActive
        ? `v${workspace.basedOnVersion.versionNo} (${workspace.basedOnVersion.year})`
        : 'Versi aktif modul sudah berubah',
      ok: baseStillActive
    }
  ];

  return (
    <PageContainer
      pageTitle={`!${workspace.sequenceNo} · ${workspace.title}`}
      pageDescription={`${workspace.module.code} · ${workspace.module.title}`}
      pageHeaderAction={
        <div className='flex flex-wrap gap-2'>
          <Button
            variant='outline'
            size='sm'
            render={<Link href={`/dashboard/modules/${workspace.moduleId}`} />}
          >
            <Icons.library className='size-4' />
            Modul
          </Button>
          {canManage && <CancelWorkspaceButton workspaceId={workspace.id} />}
        </div>
      }
    >
      <div className='space-y-6'>
        <div className='bg-card flex flex-col gap-3 rounded-2xl border px-4 py-3 lg:flex-row lg:items-center lg:justify-between'>
          <div className='flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 text-sm'>
            <Badge variant={workspaceStatusTone(workspace.status)}>
              {workspaceStatusLabels[workspace.status]}
            </Badge>
            <span className='inline-flex items-center gap-1.5 font-mono text-xs'>
              <Icons.gitBranch className='size-3.5 text-muted-foreground' />
              revisi/{workspace.targetYear}
            </span>
            <Icons.arrowRight className='text-muted-foreground size-3.5' />
            <span className='inline-flex items-center gap-1.5 font-mono text-xs'>
              main · v{workspace.basedOnVersion.versionNo}
            </span>
            <span className='text-muted-foreground hidden text-xs sm:inline'>
              target tahun {workspace.targetYear}
            </span>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            {workspace.dueDate && (
              <Badge variant='outline'>Tenggat {formatDate(workspace.dueDate)}</Badge>
            )}
            {myMembership && (
              <Badge variant='outline'>Peran Anda: {workspaceRoleLabels[myMembership.role]}</Badge>
            )}
            {!isOpen && (
              <span className='text-muted-foreground text-xs'>
                Ditutup {formatDateTime(workspace.closedAt)}
              </span>
            )}
          </div>
        </div>

        <div className='grid gap-6 lg:grid-cols-3 lg:items-start'>
          <div className='space-y-6 lg:col-span-2'>
            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <Icons.info className='size-4' />
                  Scope revisi
                </CardTitle>
                <CardDescription>
                  Dibuat oleh {workspace.createdBy.name} pada {formatDate(workspace.createdAt)} ·
                  target tahun {workspace.targetYear}.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className='text-sm leading-relaxed whitespace-pre-line'>{workspace.scope}</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <Icons.gitCommit className='size-4' />
                  Commit di MR ini ({commits.length})
                </CardTitle>
                <CardDescription>
                  Setiap submission yang disetujui menjadi commit di branch ini. Commit lama tetap
                  tersimpan meski item dibuka kembali.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {commits.length === 0 ? (
                  <p className='text-muted-foreground text-sm'>
                    Belum ada commit yang disetujui. Commit muncul setelah reviewer menyetujui
                    submission.
                  </p>
                ) : (
                  <ol className='border-border ml-1.5 space-y-4 border-l pl-5'>
                    {commits.map((commit) => (
                      <li key={commit.id} className='relative'>
                        <span className='bg-card border-primary absolute top-1 -left-[27px] flex size-3.5 items-center justify-center rounded-full border-2' />
                        <div className='space-y-1.5'>
                          <div className='flex flex-wrap items-center gap-2'>
                            <span className='font-mono text-xs font-semibold'>
                              s{commit.versionNo}
                            </span>
                            <span className='text-sm font-medium'>{commit.itemTitle}</span>
                            <Badge variant='secondary'>Disetujui</Badge>
                          </div>
                          <p className='text-sm leading-relaxed whitespace-pre-line'>
                            {commit.note || 'Tanpa catatan submission.'}
                          </p>
                          <p className='text-muted-foreground text-[11px]'>
                            {commit.uploadedBy.name} ·{' '}
                            {formatDateTime(commit.reviewedAt ?? commit.createdAt)}
                            {commit.approvedBy ? ` · disetujui ${commit.approvedBy}` : ''}
                          </p>
                          <FileLinks file={commit.sourceFile} allowDownload={false} />
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className='flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between'>
                  <div>
                    <CardTitle className='flex items-center gap-2'>
                      <Icons.listCheck className='size-4' />
                      Item pekerjaan ({workspace.workItems.length})
                    </CardTitle>
                    <CardDescription>
                      {workspace.workItems.filter((item) => item.status === 'APPROVED').length}{' '}
                      disetujui · {requiredItems.length - requiredApproved} item wajib belum selesai
                    </CardDescription>
                  </div>
                  {canManage && (
                    <AddWorkItemDialog workspaceId={workspace.id} members={memberOptions} />
                  )}
                </div>
              </CardHeader>
              <CardContent className='space-y-3'>
                {workspace.workItems.length === 0 ? (
                  <p className='text-muted-foreground text-sm'>
                    Belum ada item. Tambahkan bab, reviewer, auditor, atau finalisasi agar pekerjaan
                    dapat dilacak.
                  </p>
                ) : (
                  workspace.workItems.map((item) => {
                    const latest = item.submissions[0];
                    return (
                      <div
                        key={item.id}
                        className='flex flex-col gap-3 rounded-xl border p-4 lg:flex-row lg:items-start lg:justify-between'
                      >
                        <div className='min-w-0 flex-1 space-y-1'>
                          <div className='flex flex-wrap items-center gap-2'>
                            <span className='text-sm font-medium'>{item.title}</span>
                            <Badge variant='outline'>
                              {workItemKindLabels[item.kind] ?? item.kind}
                            </Badge>
                            {item.required ? (
                              <Badge variant='secondary'>Wajib</Badge>
                            ) : (
                              <Badge variant='outline'>Opsional</Badge>
                            )}
                            <Badge variant={workItemStatusTone(item.status)}>
                              {workItemStatusLabels[item.status] ?? item.status}
                            </Badge>
                          </div>
                          {item.description && (
                            <p className='text-muted-foreground line-clamp-2 text-xs whitespace-pre-line'>
                              {item.description}
                            </p>
                          )}
                          <p className='text-muted-foreground text-xs'>
                            Assignee: {item.assignee?.name ?? 'Belum ditugaskan'}
                            {item.dueDate ? ` · tenggat ${formatDate(item.dueDate)}` : ''}
                            {latest
                              ? ` · submission terakhir v${latest.versionNo} oleh ${latest.uploadedBy.name}`
                              : ' · belum ada submission'}
                          </p>
                          {latest?.reviews[0] && latest.status === 'CHANGES_REQUESTED' && (
                            <p className='text-destructive text-xs'>
                              Catatan review: {latest.reviews[0].note || 'Tanpa catatan'} —{' '}
                              {latest.reviews[0].reviewer.name}
                            </p>
                          )}
                        </div>
                        <div className='flex flex-wrap items-center gap-2'>
                          {latest &&
                            latest.status === 'SUBMITTED' &&
                            canReview(latest.uploadedById) && (
                              <ReviewSubmissionDialog
                                submissionId={latest.id}
                                itemTitle={item.title}
                                versionNo={latest.versionNo}
                              />
                            )}
                          <Button
                            variant='outline'
                            size='sm'
                            render={
                              <Link
                                href={`/dashboard/workspaces/${workspace.id}/items/${item.id}`}
                              />
                            }
                          >
                            Buka item
                            <Icons.arrowRight className='size-4' />
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>
          <div className='space-y-6'>
            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <Icons.gitMerge className='size-4' />
                  Merge request
                </CardTitle>
                <CardDescription>
                  {workspace.status === 'PUBLISHED'
                    ? `Sudah digabung menjadi v${workspace.publishedVersion?.versionNo ?? '?'} (${workspace.publishedVersion?.year ?? workspace.targetYear}).`
                    : workspace.status === 'CANCELLED'
                      ? 'Ditutup tanpa merge. Riwayat tetap tersimpan.'
                      : `Siap di-merge menjadi v${nextVersionNo} (${workspace.targetYear}) bila semua checks hijau.`}
                </CardDescription>
              </CardHeader>
              <CardContent className='space-y-4'>
                {workspace.status === 'OPEN' && (
                  <div className='space-y-2.5'>
                    {checks.map((check) => (
                      <div key={check.label} className='flex items-start gap-2.5 text-sm'>
                        {check.ok ? (
                          <Icons.circleCheck className='text-primary mt-0.5 size-4 shrink-0' />
                        ) : (
                          <Icons.circle className='text-muted-foreground mt-0.5 size-4 shrink-0' />
                        )}
                        <div className='min-w-0'>
                          <p
                            className={cn(
                              'leading-tight font-medium',
                              !check.ok && 'text-muted-foreground'
                            )}
                          >
                            {check.label}
                          </p>
                          <p
                            className={cn(
                              'mt-0.5 text-xs',
                              check.ok ? 'text-muted-foreground' : 'text-destructive'
                            )}
                          >
                            {check.detail}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {workspace.status === 'PUBLISHED' && workspace.publishedVersion && (
                  <div className='bg-primary/5 space-y-3 rounded-xl border p-3.5'>
                    <div className='flex items-center gap-2 text-sm font-medium'>
                      <Icons.gitMerge className='size-4' />
                      Digabung ke main sebagai v{workspace.publishedVersion.versionNo}
                    </div>
                    <Button
                      variant='outline'
                      size='sm'
                      render={
                        <Link href={`/dashboard/versions/${workspace.publishedVersion.id}`} />
                      }
                    >
                      Lihat versi terbit
                      <Icons.arrowRight className='size-4' />
                    </Button>
                  </div>
                )}

                {workspace.status === 'CANCELLED' && (
                  <div className='bg-muted/40 flex items-center gap-2 rounded-xl border p-3.5 text-sm text-muted-foreground'>
                    <Icons.close className='size-4' />
                    Merge request ditutup tanpa menghasilkan versi baru.
                  </div>
                )}

                {workspace.status === 'OPEN' && !baseStillActive && (
                  <p className='bg-destructive/10 text-destructive rounded-lg px-3 py-2 text-xs leading-relaxed'>
                    Versi aktif modul sudah berubah. Batalkan MR ini dan buat revisi baru dari versi
                    aktif terbaru agar tidak menimpa perubahan lain.
                  </p>
                )}

                {workspace.status === 'OPEN' &&
                  allRequiredApproved &&
                  !readyCandidate &&
                  canManage && <UploadCandidateDialog workspaceId={workspace.id} />}

                {workspace.status === 'OPEN' && readyCandidate && (
                  <div className='bg-muted/30 space-y-3 rounded-xl border p-3.5'>
                    <div className='flex flex-wrap items-center gap-2'>
                      <Badge variant='secondary'>Kandidat siap</Badge>
                      <span className='text-muted-foreground text-xs'>
                        {formatDateTime(readyCandidate.createdAt)} · {readyCandidate.createdBy.name}
                      </span>
                    </div>
                    <p className='text-sm leading-relaxed whitespace-pre-line'>
                      {readyCandidate.note}
                    </p>
                    <FileLinks file={readyCandidate.sourceFile} />
                    {canManage && allRequiredApproved && baseStillActive && (
                      <div className='flex flex-wrap items-center gap-2 pt-1'>
                        <PublishWorkspaceButton
                          workspaceId={workspace.id}
                          versionNo={nextVersionNo}
                        />
                        <span className='text-muted-foreground text-xs'>
                          menggantikan v{workspace.basedOnVersion.versionNo} sebagai versi aktif
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {workspace.status === 'OPEN' && !canManage && (
                  <p className='text-muted-foreground text-xs leading-relaxed'>
                    Hanya lead workspace atau admin yang dapat mengunggah file final dan melakukan
                    merge.
                  </p>
                )}

                {workspace.candidates.length > 0 && (
                  <div className='space-y-2 border-t pt-4'>
                    <p className='text-sm font-medium'>Riwayat kandidat</p>
                    {workspace.candidates.map((candidate) => (
                      <div key={candidate.id} className='space-y-1.5 rounded-lg border p-2.5'>
                        <div className='flex flex-wrap items-center gap-2'>
                          <Badge variant={candidate.status === 'READY' ? 'secondary' : 'outline'}>
                            {candidateStatusLabels[candidate.status] ?? candidate.status}
                          </Badge>
                          <span className='text-muted-foreground text-[11px]'>
                            {formatDate(candidate.createdAt)} · {candidate.createdBy.name}
                          </span>
                        </div>
                        <p className='line-clamp-2 text-xs leading-relaxed'>{candidate.note}</p>
                        <FileLinks file={candidate.sourceFile} allowDownload={false} />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <Icons.teams className='size-4' />
                  Anggota ({workspace.members.length})
                </CardTitle>
                <CardDescription>
                  Lead dan reviewer staff menentukan siapa yang dapat menyetujui.
                </CardDescription>
              </CardHeader>
              <CardContent className='space-y-3'>
                {canManage && (
                  <AddMemberDialog
                    workspaceId={workspace.id}
                    users={activeUsers.map((item) => ({ ...item }))}
                  />
                )}
                <div className='space-y-2'>
                  {workspace.members.map((member) => (
                    <div key={member.id} className='rounded-lg border p-2.5'>
                      <div className='flex items-start justify-between gap-2'>
                        <div className='min-w-0'>
                          <p className='truncate text-sm font-medium'>{member.user.name}</p>
                          <p className='text-muted-foreground truncate text-xs'>
                            {member.user.email}
                          </p>
                        </div>
                        <Badge variant='outline'>
                          {workspaceRoleLabels[member.role] ?? member.role}
                        </Badge>
                      </div>
                      <div className='mt-2 flex items-center justify-between gap-2'>
                        <span className='text-muted-foreground text-xs'>
                          Role global: {roleLabels[member.user.role]}
                        </span>
                        {canManage && (
                          <RemoveMemberButton
                            workspaceId={workspace.id}
                            memberId={member.id}
                            memberName={member.user.name}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
