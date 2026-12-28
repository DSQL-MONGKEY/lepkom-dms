/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */
import PageContainer from '@/components/layout/page-container';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { prisma } from '@/lib/db';
import {
  formatDate,
  workspaceRoleLabels,
  workspaceStatusLabels,
  workspaceStatusTone,
  workItemStatusLabels,
  workItemStatusTone
} from '@/lib/labels';
import { cn } from '@/lib/utils';
import { isStaff } from '@/server/auth/access';
import { requirePageUser } from '@/server/auth/session';
import Link from 'next/link';
import type { ReactNode } from 'react';

export const metadata = { title: 'Ringkasan' };

function Panel({ children }: { children: ReactNode }) {
  return <div className='bg-card overflow-hidden rounded-2xl border'>{children}</div>;
}

function EmptyRow({ children }: { children: ReactNode }) {
  return <p className='text-muted-foreground px-4 py-6 text-sm leading-relaxed'>{children}</p>;
}

export default async function DashboardPage() {
  const user = await requirePageUser();
  const staff = isStaff(user);

  const visibleWorkspaceWhere = staff
    ? { status: 'OPEN' as const }
    : { status: 'OPEN' as const, members: { some: { userId: user.id } } };

  const [
    moduleCount,
    activeVersionCount,
    openWorkspaces,
    myItems,
    pendingSubmissions,
    recentVersions
  ] = await Promise.all([
    prisma.module.count({ where: { archivedAt: null } }),
    prisma.moduleVersion.count({ where: { isActive: true, module: { archivedAt: null } } }),
    prisma.revisionWorkspace.findMany({
      where: visibleWorkspaceWhere,
      include: {
        module: { select: { code: true, title: true } },
        basedOnVersion: { select: { versionNo: true, year: true } },
        members: { where: { userId: user.id }, select: { role: true } },
        workItems: { select: { status: true, required: true } },
        candidates: { where: { status: 'READY' }, select: { id: true }, take: 1 }
      },
      orderBy: { updatedAt: 'desc' },
      take: 5
    }),
    prisma.workItem.findMany({
      where: {
        assigneeId: user.id,
        status: { in: ['TODO', 'IN_PROGRESS', 'CHANGES_REQUESTED', 'BLOCKED'] },
        workspace: { status: 'OPEN' }
      },
      include: { workspace: { include: { module: { select: { code: true, title: true } } } } },
      orderBy: [{ dueDate: 'asc' }, { sortOrder: 'asc' }],
      take: 6
    }),
    staff
      ? prisma.submission.findMany({
          where: {
            status: 'SUBMITTED',
            uploadedById: { not: user.id },
            workItem: {
              workspace: {
                status: 'OPEN',
                ...(user.role === 'ADMIN'
                  ? {}
                  : {
                      members: {
                        some: { userId: user.id, role: { in: ['LEAD', 'REVIEWER'] } }
                      }
                    })
              }
            }
          },
          include: {
            uploadedBy: { select: { name: true } },
            workItem: {
              include: {
                workspace: {
                  include: { module: { select: { code: true, title: true } } }
                }
              }
            }
          },
          orderBy: { createdAt: 'asc' },
          take: 6
        })
      : Promise.resolve([]),
    prisma.moduleVersion.findMany({
      where: { module: { archivedAt: null } },
      include: {
        module: { select: { id: true, code: true, title: true } },
        originWorkspace: { select: { sequenceNo: true } }
      },
      orderBy: { publishedAt: 'desc' },
      take: 5
    })
  ]);

  const stats = [
    {
      label: 'Modul aktif',
      value: moduleCount,
      note: `${activeVersionCount} versi sedang digunakan`
    },
    {
      label: 'MR terbuka',
      value: openWorkspaces.length,
      note: 'Revisi yang dapat Anda lihat'
    },
    {
      label: 'Tugas saya',
      value: myItems.length,
      note: 'Belum selesai atau perlu revisi'
    },
    ...(staff
      ? [
          {
            label: 'Menunggu review',
            value: pendingSubmissions.length,
            note: 'Submission yang dapat Anda setujui'
          }
        ]
      : [])
  ];

  const firstName = user.name.split(' ')[0];

  return (
    <PageContainer
      pageTitle={`Selamat datang, ${firstName}`}
      pageDescription='Meja kerja arsip modul LepKom: antrean review, tugas, dan merge request yang perlu perhatian.'
      pageHeaderAction={
        <>
          <Button variant='outline' render={<Link href='/dashboard/modules' />}>
            <Icons.library className='size-4' />
            Lihat modul
          </Button>
          {staff && (
            <Button render={<Link href='/dashboard/modules/new' />}>
              <Icons.add className='size-4' />
              Modul baru
            </Button>
          )}
        </>
      }
    >
      <div className='min-w-0 space-y-8'>
        <section aria-label='Ringkasan arsip' className='min-w-0'>
          <div
            className={cn(
              'bg-card grid grid-cols-1 overflow-hidden rounded-2xl border',
              stats.length === 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
            )}
          >
            {stats.map((stat, index) => (
              <div
                key={stat.label}
                className={cn(
                  'flex flex-col justify-between gap-3 px-4 py-4 sm:px-5 sm:py-5',
                  index > 0 && 'border-t sm:border-t-0 sm:border-l',
                  stats.length === 4 && index >= 2 && 'sm:border-t lg:border-t-0',
                  stats.length === 4 && index === 2 && 'sm:border-l-0 lg:border-l'
                )}
              >
                <p className='text-muted-foreground text-xs font-medium'>{stat.label}</p>
                <div>
                  <p className='text-3xl font-semibold tracking-tight tabular-nums'>{stat.value}</p>
                  <p className='text-muted-foreground mt-1 text-xs leading-snug'>{stat.note}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className='grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]'>
          <div className='min-w-0 space-y-8'>
            {staff && (
              <section aria-labelledby='review-heading' className='min-w-0'>
                <div className='mb-3 flex min-w-0 items-end justify-between gap-3'>
                  <div>
                    <h2 id='review-heading' className='text-base font-semibold'>
                      Menunggu review Anda
                    </h2>
                    <p className='text-muted-foreground mt-0.5 text-sm'>
                      Submission yang dapat Anda setujui atau minta revisi.
                    </p>
                  </div>
                  {pendingSubmissions.length > 0 && (
                    <Badge variant='secondary'>{pendingSubmissions.length} antrean</Badge>
                  )}
                </div>
                <Panel>
                  {pendingSubmissions.length === 0 ? (
                    <EmptyRow>Tidak ada submission yang menunggu review Anda saat ini.</EmptyRow>
                  ) : (
                    pendingSubmissions.map((submission) => (
                      <Link
                        key={submission.id}
                        href={`/dashboard/workspaces/${submission.workItem.workspaceId}/items/${submission.workItemId}`}
                        className='group hover:bg-muted/35 flex items-start gap-3 border-b px-4 py-3.5 transition-colors last:border-b-0'
                      >
                        <span className='bg-primary/10 text-primary mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl'>
                          <Icons.gitPullRequest className='size-4' />
                        </span>
                        <span className='min-w-0 flex-1'>
                          <span className='block truncate text-sm font-medium'>
                            {submission.workItem.title}
                          </span>
                          <span className='text-muted-foreground mt-0.5 block truncate text-xs'>
                            {submission.workItem.workspace.module.code} ·{' '}
                            {submission.workItem.workspace.title} · s{submission.versionNo} oleh{' '}
                            {submission.uploadedBy.name}
                          </span>
                        </span>
                        <span className='flex shrink-0 items-center gap-2'>
                          <Badge variant='secondary'>Review</Badge>
                          <Icons.arrowRight className='text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5' />
                        </span>
                      </Link>
                    ))
                  )}
                </Panel>
              </section>
            )}

            <section aria-labelledby='tasks-heading' className='min-w-0'>
              <div className='mb-3'>
                <h2 id='tasks-heading' className='text-base font-semibold'>
                  Tugas saya
                </h2>
                <p className='text-muted-foreground mt-0.5 text-sm'>
                  Item yang ditugaskan kepada Anda dan masih perlu dikerjakan.
                </p>
              </div>
              <Panel>
                {myItems.length === 0 ? (
                  <EmptyRow>Tidak ada tugas aktif untuk Anda saat ini.</EmptyRow>
                ) : (
                  myItems.map((item) => (
                    <Link
                      key={item.id}
                      href={`/dashboard/workspaces/${item.workspaceId}/items/${item.id}`}
                      className='group hover:bg-muted/35 flex items-start gap-3 border-b px-4 py-3.5 transition-colors last:border-b-0'
                    >
                      <span className='bg-chart-2/15 text-chart-2 mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl'>
                        <Icons.listCheck className='size-4' />
                      </span>
                      <span className='min-w-0 flex-1'>
                        <span className='block truncate text-sm font-medium'>{item.title}</span>
                        <span className='text-muted-foreground mt-0.5 block truncate text-xs'>
                          {item.workspace.module.code} · {item.workspace.title}
                          {item.dueDate ? ` · tenggat ${formatDate(item.dueDate)}` : ''}
                        </span>
                      </span>
                      <span className='flex shrink-0 items-center gap-2'>
                        <Badge variant={workItemStatusTone(item.status)}>
                          {workItemStatusLabels[item.status]}
                        </Badge>
                        <Icons.arrowRight className='text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5' />
                      </span>
                    </Link>
                  ))
                )}
              </Panel>
            </section>
          </div>

          <div className='min-w-0 space-y-8'>
            <section aria-labelledby='mr-heading' className='min-w-0'>
              <div className='mb-3 flex min-w-0 items-end justify-between gap-3'>
                <div>
                  <h2 id='mr-heading' className='text-base font-semibold'>
                    MR terbuka
                  </h2>
                  <p className='text-muted-foreground mt-0.5 text-sm'>
                    Revisi modul yang sedang berjalan.
                  </p>
                </div>
                <Link
                  href='/dashboard/workspaces'
                  className='text-muted-foreground hover:text-foreground text-xs font-medium'
                >
                  Semua MR
                </Link>
              </div>
              <Panel>
                {openWorkspaces.length === 0 ? (
                  <EmptyRow>Belum ada merge request yang terbuka.</EmptyRow>
                ) : (
                  openWorkspaces.map((workspace) => {
                    const required = workspace.workItems.filter((item) => item.required);
                    const approved = required.filter((item) => item.status === 'APPROVED').length;
                    const membership = workspace.members[0];
                    const progress = required.length > 0 ? (approved / required.length) * 100 : 0;
                    return (
                      <Link
                        key={workspace.id}
                        href={`/dashboard/workspaces/${workspace.id}`}
                        className='group hover:bg-muted/35 block border-b px-4 py-3.5 transition-colors last:border-b-0'
                      >
                        <div className='flex items-start justify-between gap-3'>
                          <div className='min-w-0'>
                            <p className='truncate text-sm font-medium'>
                              <span className='text-muted-foreground mr-1.5 font-mono text-xs'>
                                !{workspace.sequenceNo}
                              </span>
                              {workspace.title}
                            </p>
                            <p className='text-muted-foreground mt-0.5 truncate text-xs'>
                              {workspace.module.code} · {workspace.module.title}
                            </p>
                          </div>
                          <div className='flex shrink-0 flex-wrap items-center justify-end gap-1.5'>
                            {membership && (
                              <Badge variant='outline'>
                                {workspaceRoleLabels[membership.role]}
                              </Badge>
                            )}
                            <Badge variant={workspaceStatusTone(workspace.status)}>
                              {workspaceStatusLabels[workspace.status]}
                            </Badge>
                          </div>
                        </div>
                        <div className='mt-3 flex items-center gap-3'>
                          <div className='bg-muted h-1.5 flex-1 overflow-hidden rounded-full'>
                            <div
                              className='bg-primary h-full rounded-full'
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <span className='text-muted-foreground shrink-0 text-[11px] tabular-nums'>
                            {approved}/{required.length} wajib · v
                            {workspace.basedOnVersion.versionNo} → {workspace.targetYear}
                          </span>
                        </div>
                      </Link>
                    );
                  })
                )}
              </Panel>
            </section>

            <section aria-labelledby='versions-heading' className='min-w-0'>
              <div className='mb-3 flex min-w-0 items-end justify-between gap-3'>
                <div>
                  <h2 id='versions-heading' className='text-base font-semibold'>
                    Versi terbaru
                  </h2>
                  <p className='text-muted-foreground mt-0.5 text-sm'>
                    Commit yang baru diterbitkan atau diimpor.
                  </p>
                </div>
                <Link
                  href='/dashboard/modules'
                  className='text-muted-foreground hover:text-foreground text-xs font-medium'
                >
                  Semua modul
                </Link>
              </div>
              <Panel>
                {recentVersions.length === 0 ? (
                  <EmptyRow>Belum ada versi modul yang diterbitkan.</EmptyRow>
                ) : (
                  recentVersions.map((version) => (
                    <Link
                      key={version.id}
                      href={`/dashboard/versions/${version.id}`}
                      className='group hover:bg-muted/35 flex items-start gap-3 border-b px-4 py-3.5 transition-colors last:border-b-0'
                    >
                      <span className='bg-muted text-muted-foreground mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl font-mono text-[11px] font-semibold'>
                        v{version.versionNo}
                      </span>
                      <span className='min-w-0 flex-1'>
                        <span className='block truncate text-sm font-medium'>
                          {version.module.title}
                        </span>
                        <span className='text-muted-foreground mt-0.5 block truncate text-xs'>
                          {version.module.code} · {version.year} · {formatDate(version.publishedAt)}
                          {version.originWorkspace
                            ? ` · !${version.originWorkspace.sequenceNo}`
                            : ' · impor arsip'}
                        </span>
                      </span>
                      {version.isActive ? (
                        <Badge>AKTIF</Badge>
                      ) : (
                        <Badge variant='outline'>Arsip</Badge>
                      )}
                    </Link>
                  ))
                )}
              </Panel>
            </section>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
