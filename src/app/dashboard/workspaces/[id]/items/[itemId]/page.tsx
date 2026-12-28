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
  submissionStatusLabels,
  submissionStatusTone,
  workItemKindLabels,
  workItemStatusLabels,
  workItemStatusTone,
  workspaceRoleLabels
} from '@/lib/labels';
import { canApproveSubmission, getWorkspaceAccess } from '@/server/auth/access';
import { requirePageUser } from '@/server/auth/session';
import { AppError } from '@/server/errors';
import { ForbiddenState } from '@/components/status-states';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import {
  EditWorkItemDialog,
  WorkItemReopenButton,
  CancelWorkItemButton
} from '@/features/workspaces/components/edit-work-item-dialog';
import { UploadSubmissionDialog } from '@/features/workspaces/components/upload-submission-dialog';
import { ReviewSubmissionDialog } from '@/features/workspaces/components/review-submission-dialog';

export const metadata = { title: 'Item Pekerjaan' };

export default async function WorkItemPage({
  params
}: {
  params: Promise<{ id: string; itemId: string }>;
}) {
  const user = await requirePageUser();
  const { id: workspaceId, itemId } = await params;

  let forbidden = false;
  try {
    const access = await getWorkspaceAccess(user, workspaceId);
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

  const item = await prisma.workItem.findUnique({
    where: { id: itemId },
    include: {
      assignee: { select: { id: true, name: true } },
      createdBy: { select: { name: true } },
      workspace: {
        include: {
          module: { select: { id: true, code: true, title: true } },
          members: {
            include: { user: { select: { id: true, name: true } } },
            orderBy: { createdAt: 'asc' }
          }
        }
      },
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
  });
  if (!item || item.workspaceId !== workspaceId) notFound();

  const workspace = item.workspace;
  const isOpen = workspace.status === 'OPEN';
  const myMembership = workspace.members.find((member) => member.userId === user.id);
  const canManage = isOpen && (myMembership?.role === 'LEAD' || user.role === 'ADMIN');
  const latest = item.submissions[0];
  const nextVersionNo = (latest?.versionNo ?? 0) + 1;
  const canSubmit =
    isOpen &&
    item.assigneeId === user.id &&
    item.status !== 'APPROVED' &&
    item.status !== 'CANCELLED' &&
    latest?.status !== 'SUBMITTED';
  const canReview = Boolean(
    latest &&
    latest.status === 'SUBMITTED' &&
    isOpen &&
    canApproveSubmission(user, myMembership?.role ?? null, latest.uploadedById)
  );
  const memberOptions = workspace.members.map((member) => ({
    id: member.userId,
    name: member.user.name,
    role: workspaceRoleLabels[member.role] ?? member.role
  }));

  return (
    <PageContainer
      pageTitle={item.title}
      pageDescription={`${workspace.module.code} · ${workspace.module.title} · workspace ${workspace.title}`}
      pageHeaderAction={
        canManage ? (
          <div className='flex flex-wrap gap-2'>
            <EditWorkItemDialog
              workspaceId={workspace.id}
              item={{
                id: item.id,
                title: item.title,
                description: item.description,
                kind: item.kind,
                assigneeId: item.assigneeId,
                required: item.required,
                dueDate: item.dueDate
              }}
              members={memberOptions}
            />
            {item.status === 'APPROVED' && (
              <WorkItemReopenButton workspaceId={workspace.id} itemId={item.id} />
            )}
            {item.status !== 'APPROVED' && item.status !== 'CANCELLED' && (
              <CancelWorkItemButton workspaceId={workspace.id} itemId={item.id} />
            )}
          </div>
        ) : (
          <Button
            variant='outline'
            size='sm'
            render={<Link href={`/dashboard/workspaces/${workspace.id}`} />}
          >
            <Icons.arrowLeft className='size-4' />
            Kembali ke workspace
          </Button>
        )
      }
    >
      <div className='space-y-6'>
        <div className='flex flex-wrap items-center gap-2'>
          <Badge variant={workItemStatusTone(item.status)}>
            {workItemStatusLabels[item.status] ?? item.status}
          </Badge>
          <Badge variant='outline'>{workItemKindLabels[item.kind] ?? item.kind}</Badge>
          {item.required ? (
            <Badge variant='secondary'>Wajib</Badge>
          ) : (
            <Badge variant='outline'>Opsional</Badge>
          )}
          {myMembership && (
            <Badge variant='outline'>Peran Anda: {workspaceRoleLabels[myMembership.role]}</Badge>
          )}
          {!isOpen && <Badge variant='outline'>Workspace ditutup · hanya baca</Badge>}
        </div>

        <div className='grid gap-4 lg:grid-cols-3'>
          <Card className='lg:col-span-2'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Icons.info className='size-4' />
                Scope pekerjaan
              </CardTitle>
              <CardDescription>
                Dibuat oleh {item.createdBy.name} pada {formatDate(item.createdAt)}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className='text-sm leading-relaxed whitespace-pre-line'>
                {item.description || 'Tidak ada deskripsi tambahan untuk item ini.'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Penugasan</CardTitle>
            </CardHeader>
            <CardContent className='space-y-3 text-sm'>
              <div className='flex justify-between gap-3'>
                <span className='text-muted-foreground'>Assignee</span>
                <span className='text-right font-medium'>
                  {item.assignee?.name ?? 'Belum ditugaskan'}
                </span>
              </div>
              <div className='flex justify-between gap-3'>
                <span className='text-muted-foreground'>Tenggat</span>
                <span>{formatDate(item.dueDate)}</span>
              </div>
              <div className='flex justify-between gap-3'>
                <span className='text-muted-foreground'>Versi submission</span>
                <span>{latest ? `v${latest.versionNo}` : '—'}</span>
              </div>
              {latest?.reviews[0] && (
                <div className='bg-muted/40 rounded-lg border p-3 text-xs'>
                  <p className='font-medium'>
                    Review terakhir:{' '}
                    {latest.reviews[0].decision === 'APPROVED' ? 'Disetujui' : 'Perlu revisi'}
                  </p>
                  <p className='text-muted-foreground mt-1'>
                    oleh {latest.reviews[0].reviewer.name} ·{' '}
                    {formatDateTime(latest.reviews[0].createdAt)}
                  </p>
                  {latest.reviews[0].note && (
                    <p className='mt-2 whitespace-pre-line'>{latest.reviews[0].note}</p>
                  )}
                </div>
              )}
              <div className='space-y-2 pt-1'>
                {canSubmit && (
                  <UploadSubmissionDialog
                    workspaceId={workspace.id}
                    itemId={item.id}
                    nextVersionNo={nextVersionNo}
                  />
                )}
                {isOpen && item.status === 'SUBMITTED' && !canReview && (
                  <p className='text-muted-foreground text-xs'>
                    Submission sedang menunggu review staff yang ditugaskan.
                  </p>
                )}
                {isOpen && item.status === 'APPROVED' && (
                  <p className='text-muted-foreground text-xs'>
                    Item sudah disetujui. Lead atau admin dapat membuka kembali bila masih perlu
                    revisi.
                  </p>
                )}
                {isOpen &&
                  item.status !== 'CANCELLED' &&
                  item.assigneeId &&
                  item.assigneeId !== user.id &&
                  item.status !== 'APPROVED' &&
                  latest?.status !== 'SUBMITTED' && (
                    <p className='text-muted-foreground text-xs'>
                      Hanya assignee ({item.assignee?.name}) yang dapat mengunggah submission untuk
                      item ini.
                    </p>
                  )}
                {isOpen && !item.assigneeId && (
                  <p className='text-muted-foreground text-xs'>
                    Tugaskan item kepada anggota workspace agar submission dapat diunggah.
                  </p>
                )}
                {item.status === 'CANCELLED' && (
                  <p className='text-muted-foreground text-xs'>
                    Item ini dibatalkan dan tidak dihitung dalam finalisasi.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className='flex items-center gap-2'>
              <Icons.history className='size-4' />
              Riwayat submission
            </CardTitle>
            <CardDescription>
              Setiap versi upload dan keputusan review disimpan permanen. Versi terbaru ada di
              paling atas.
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            {item.submissions.length === 0 ? (
              <p className='text-muted-foreground text-sm'>Belum ada submission untuk item ini.</p>
            ) : (
              item.submissions.map((submission, index) => {
                const isLatest = index === 0;
                const file = submission.sourceFile;
                const hasPreview =
                  file.mimeType === 'application/pdf' || file.previewStatus === 'READY';
                return (
                  <div key={submission.id} className='rounded-xl border p-4'>
                    <div className='flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between'>
                      <div className='min-w-0 flex-1 space-y-2'>
                        <div className='flex flex-wrap items-center gap-2'>
                          <span className='font-semibold'>Submission v{submission.versionNo}</span>
                          <Badge variant={submissionStatusTone(submission.status)}>
                            {submissionStatusLabels[submission.status] ?? submission.status}
                          </Badge>
                          {isLatest && <Badge variant='outline'>Terbaru</Badge>}
                        </div>
                        <p className='text-muted-foreground text-xs'>
                          Diunggah {formatDateTime(submission.createdAt)} oleh{' '}
                          {submission.uploadedBy.name}
                          {submission.reviewedAt
                            ? ` · direview ${formatDateTime(submission.reviewedAt)}`
                            : ''}
                        </p>
                        {submission.note && (
                          <p className='bg-muted/40 rounded-lg border p-3 text-sm leading-relaxed whitespace-pre-line'>
                            {submission.note}
                          </p>
                        )}
                        <FileLinks file={file} />
                        {submission.reviews.length > 0 && (
                          <div className='space-y-2 pt-1'>
                            {submission.reviews.map((review) => (
                              <div
                                key={review.id}
                                className='bg-muted/30 rounded-lg border p-3 text-xs'
                              >
                                <div className='flex flex-wrap items-center gap-2'>
                                  <Badge
                                    variant={
                                      review.decision === 'APPROVED' ? 'default' : 'destructive'
                                    }
                                  >
                                    {review.decision === 'APPROVED' ? 'Disetujui' : 'Perlu revisi'}
                                  </Badge>
                                  <span className='font-medium'>{review.reviewer.name}</span>
                                  <span className='text-muted-foreground'>
                                    {formatDateTime(review.createdAt)}
                                  </span>
                                </div>
                                {review.note && (
                                  <p className='mt-2 text-sm whitespace-pre-line'>{review.note}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      {isLatest && canReview && latest && (
                        <div className='shrink-0'>
                          <ReviewSubmissionDialog
                            submissionId={latest.id}
                            itemTitle={item.title}
                            versionNo={latest.versionNo}
                          />
                        </div>
                      )}
                    </div>
                    {isLatest && hasPreview && (
                      <div className='mt-4'>
                        <p className='mb-2 text-xs font-medium text-muted-foreground'>
                          Pratinjau PDF submission terbaru
                        </p>
                        <iframe
                          title={`Pratinjau submission v${submission.versionNo}`}
                          src={`/api/files/${file.id}/preview`}
                          className='bg-muted h-[60vh] w-full rounded-lg border'
                        />
                      </div>
                    )}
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
