/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */
import PageContainer from '@/components/layout/page-container';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { formatDateTime } from '@/lib/labels';
import { isStaff } from '@/server/auth/access';
import { requirePageUser } from '@/server/auth/session';
import {
  AUDIT_PAGE_SIZE,
  auditKeysetWhere,
  buildAuditPageHref,
  resolveAuditPage
} from '@/features/audit/lib/audit-pagination';
import Link from 'next/link';
import { redirect } from 'next/navigation';

export const metadata = { title: 'Jejak Audit' };

type AuditPageProps = {
  searchParams: Promise<{
    after?: string | string[];
    before?: string | string[];
    page?: string | string[];
  }>;
};

function metadataPreview(metadata: unknown): { preview: string | null; full: string | null } {
  if (metadata === null || metadata === undefined) return { preview: null, full: null };
  const full = JSON.stringify(metadata);
  if (full.length <= 140) return { preview: full, full };
  return { preview: `${full.slice(0, 139)}…`, full };
}

export default async function AuditPage({ searchParams }: AuditPageProps) {
  const user = await requirePageUser();
  if (!isStaff(user)) redirect('/dashboard');

  const params = await searchParams;
  const { direction, cursor, page } = resolveAuditPage({
    after: params.after,
    before: params.before,
    page: params.page
  });

  // Keyset pagination: ambil limit + 1 untuk mengetahui apakah masih ada halaman
  // berikutnya tanpa COUNT(*) dan tanpa OFFSET yang memindai banyak baris.
  const fetched = await prisma.auditLog.findMany({
    where: cursor && direction !== 'initial' ? auditKeysetWhere(cursor, direction) : undefined,
    orderBy:
      direction === 'before'
        ? [{ createdAt: 'asc' }, { id: 'asc' }]
        : [{ createdAt: 'desc' }, { id: 'desc' }],
    take: AUDIT_PAGE_SIZE + 1,
    select: {
      id: true,
      createdAt: true,
      action: true,
      entityType: true,
      entityId: true,
      metadata: true,
      actor: { select: { name: true, email: true } }
    }
  });

  const hasExtra = fetched.length > AUDIT_PAGE_SIZE;
  const pageRows = fetched.slice(0, AUDIT_PAGE_SIZE);
  // Halaman "sebelumnya" diambil dengan urutan naik lalu dibalik agar tetap terbaru-di-atas.
  if (direction === 'before') pageRows.reverse();

  const hasPrevious = direction === 'before' ? hasExtra : page > 1;
  const hasNext = direction === 'before' ? pageRows.length > 0 : hasExtra;

  const previousHref = hasPrevious
    ? pageRows.length > 0
      ? buildAuditPageHref({
          cursor: { createdAt: pageRows[0].createdAt, id: pageRows[0].id },
          direction: 'before',
          page: Math.max(1, page - 1)
        })
      : '/dashboard/audit'
    : null;

  const nextHref =
    hasNext && pageRows.length > 0
      ? buildAuditPageHref({
          cursor: {
            createdAt: pageRows[pageRows.length - 1].createdAt,
            id: pageRows[pageRows.length - 1].id
          },
          direction: 'after',
          page: page + 1
        })
      : null;

  return (
    <PageContainer
      pageTitle='Jejak Audit'
      pageDescription='Catatan kronologis aksi penting: publikasi, approval, perubahan akses, dan share publik. Ditampilkan 10 log terbaru per halaman.'
    >
      <Card className='overflow-hidden py-0'>
        <div className='text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 text-xs'>
          <span>
            Menampilkan <span className='text-foreground font-medium'>{pageRows.length}</span> log
            {direction === 'initial' ? ' terbaru' : ''} · urut terbaru di atas
          </span>
          <span className='inline-flex items-center gap-2'>
            <Icons.history className='size-3.5' />
            Halaman <span className='text-foreground font-medium tabular-nums'>{page}</span> · maks.{' '}
            {AUDIT_PAGE_SIZE} per halaman
          </span>
        </div>

        <div className='overflow-x-auto'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='w-44'>Waktu</TableHead>
                <TableHead className='w-56'>Aktor</TableHead>
                <TableHead className='w-52'>Aksi</TableHead>
                <TableHead className='w-40'>Entitas</TableHead>
                <TableHead>Detail</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className='text-muted-foreground py-10 text-center text-sm'
                  >
                    {page > 1 || direction !== 'initial' ? (
                      <span className='inline-flex flex-col items-center gap-3'>
                        <span>Tidak ada log pada posisi halaman ini.</span>
                        <Button
                          variant='outline'
                          size='sm'
                          render={<Link href='/dashboard/audit' />}
                        >
                          Kembali ke log terbaru
                        </Button>
                      </span>
                    ) : (
                      'Belum ada catatan audit.'
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                pageRows.map((log) => {
                  const meta = metadataPreview(log.metadata);
                  return (
                    <TableRow key={log.id}>
                      <TableCell className='text-muted-foreground text-xs whitespace-nowrap'>
                        {formatDateTime(log.createdAt)}
                      </TableCell>
                      <TableCell className='text-sm'>
                        {log.actor ? (
                          <>
                            <span className='block font-medium'>{log.actor.name}</span>
                            <span className='text-muted-foreground text-xs'>{log.actor.email}</span>
                          </>
                        ) : (
                          <span className='text-muted-foreground'>Sistem</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <code className='bg-muted/60 rounded-md px-1.5 py-0.5 font-mono text-[11px]'>
                          {log.action}
                        </code>
                      </TableCell>
                      <TableCell className='text-xs'>
                        <span className='block font-medium'>{log.entityType}</span>
                        <span className='text-muted-foreground font-mono text-[11px]'>
                          {log.entityId.slice(0, 12)}…
                        </span>
                      </TableCell>
                      <TableCell className='text-muted-foreground max-w-96 font-mono text-[11px] break-all whitespace-normal'>
                        {meta.preview ? (
                          <span title={meta.full ?? undefined}>{meta.preview}</span>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        <div className='flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between'>
          <p className='text-muted-foreground text-xs'>
            Navigasi memakai cursor keyset, bukan offset, agar tetap ringan meskipun log terus
            bertambah.
          </p>
          <div className='flex flex-wrap items-center gap-2'>
            {(page > 1 || direction !== 'initial') && (
              <Button variant='ghost' size='sm' render={<Link href='/dashboard/audit' />}>
                <Icons.chevronsLeft className='size-4' />
                Terbaru
              </Button>
            )}
            {previousHref ? (
              <Button variant='outline' size='sm' render={<Link href={previousHref} />}>
                <Icons.chevronLeft className='size-4' />
                Sebelumnya
              </Button>
            ) : (
              <Button variant='outline' size='sm' disabled>
                <Icons.chevronLeft className='size-4' />
                Sebelumnya
              </Button>
            )}
            {nextHref ? (
              <Button variant='outline' size='sm' render={<Link href={nextHref} />}>
                Berikutnya
                <Icons.chevronRight className='size-4' />
              </Button>
            ) : (
              <Button variant='outline' size='sm' disabled>
                Berikutnya
                <Icons.chevronRight className='size-4' />
              </Button>
            )}
          </div>
        </div>
      </Card>
    </PageContainer>
  );
}
