/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */
import PageContainer from '@/components/layout/page-container';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import {
  formatDate,
  workspaceRoleLabels,
  workspaceStatusLabels,
  workspaceStatusTone
} from '@/lib/labels';
import { isStaff } from '@/server/auth/access';
import { requirePageUser } from '@/server/auth/session';
import Link from 'next/link';

export const metadata = { title: 'Merge Request' };

export default async function WorkspacesPage() {
  const user = await requirePageUser();
  const staff = isStaff(user);

  const workspaces = await prisma.revisionWorkspace.findMany({
    where: staff
      ? {}
      : {
          OR: [{ members: { some: { userId: user.id } } }, { status: 'PUBLISHED' }]
        },
    include: {
      module: { select: { code: true, title: true } },
      basedOnVersion: { select: { versionNo: true, year: true } },
      members: { where: { userId: user.id }, select: { role: true } },
      publishedVersion: { select: { id: true, versionNo: true, year: true } },
      workItems: { select: { status: true, required: true } },
      _count: { select: { members: true } }
    },
    orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    take: 100
  });

  const open = workspaces.filter((workspace) => workspace.status === 'OPEN');
  const closed = workspaces.filter((workspace) => workspace.status !== 'OPEN');

  function WorkspaceRow({ workspace }: { workspace: (typeof workspaces)[number] }) {
    const approved = workspace.workItems.filter((item) => item.status === 'APPROVED').length;
    return (
      <div className='flex flex-col gap-3 rounded-xl border p-4 md:flex-row md:items-center md:justify-between'>
        <div className='min-w-0 space-y-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <Link
              href={`/dashboard/workspaces/${workspace.id}`}
              className='hover:text-primary text-sm font-semibold hover:underline'
            >
              <span className='text-muted-foreground mr-1.5 font-mono text-xs'>
                !{workspace.sequenceNo}
              </span>
              {workspace.title}
            </Link>
            <Badge variant={workspaceStatusTone(workspace.status)}>
              {workspaceStatusLabels[workspace.status]}
            </Badge>
            {workspace.members[0] && (
              <Badge variant='outline'>
                Peran Anda: {workspaceRoleLabels[workspace.members[0].role]}
              </Badge>
            )}
          </div>
          <p className='text-muted-foreground text-xs'>
            {workspace.module.code} · {workspace.module.title} · berbasis v
            {workspace.basedOnVersion.versionNo} ({workspace.basedOnVersion.year}) · target{' '}
            {workspace.targetYear}
          </p>
          <p className='text-muted-foreground text-xs'>
            {approved}/{workspace.workItems.length} item disetujui · {workspace._count.members}{' '}
            anggota
            {workspace.dueDate ? ` · tenggat ${formatDate(workspace.dueDate)}` : ''}
            {workspace.publishedVersion
              ? ` · diterbitkan sebagai v${workspace.publishedVersion.versionNo} (${workspace.publishedVersion.year})`
              : ''}
          </p>
        </div>
        <Button
          variant='outline'
          size='sm'
          render={<Link href={`/dashboard/workspaces/${workspace.id}`} />}
        >
          Buka
          <Icons.arrowRight className='size-4' />
        </Button>
      </div>
    );
  }

  return (
    <PageContainer
      pageTitle='Merge Request'
      pageDescription='Setiap revisi modul berjalan sebagai merge request: commit submission, review, checks, lalu merge menjadi versi baru.'
      pageHeaderAction={
        staff ? (
          <Button variant='outline' render={<Link href='/dashboard/modules' />}>
            <Icons.library className='size-4' />
            Pilih modul untuk direvisi
          </Button>
        ) : undefined
      }
    >
      <div className='space-y-8'>
        <section className='space-y-3'>
          <h2 className='text-sm font-semibold uppercase tracking-wide text-muted-foreground'>
            Berjalan
          </h2>
          {open.length === 0 ? (
            <Card>
              <CardContent className='text-muted-foreground py-8 text-center text-sm'>
                Tidak ada workspace revisi yang sedang terbuka.
              </CardContent>
            </Card>
          ) : (
            <div className='space-y-3'>
              {open.map((workspace) => (
                <WorkspaceRow key={workspace.id} workspace={workspace} />
              ))}
            </div>
          )}
        </section>

        <section className='space-y-3'>
          <h2 className='text-sm font-semibold uppercase tracking-wide text-muted-foreground'>
            Riwayat
          </h2>
          {closed.length === 0 ? (
            <Card>
              <CardContent className='text-muted-foreground py-8 text-center text-sm'>
                Belum ada workspace yang selesai atau dibatalkan.
              </CardContent>
            </Card>
          ) : (
            <div className='space-y-3'>
              {closed.map((workspace) => (
                <WorkspaceRow key={workspace.id} workspace={workspace} />
              ))}
            </div>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
