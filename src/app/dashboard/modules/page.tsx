/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */
import PageContainer from '@/components/layout/page-container';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { formatDate, workspaceStatusLabels } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { isStaff } from '@/server/auth/access';
import { requirePageUser } from '@/server/auth/session';
import Link from 'next/link';

export const metadata = { title: 'Modul Kursus' };

type PageProps = { searchParams: Promise<{ q?: string; arsip?: string }> };

export default async function ModulesPage({ searchParams }: PageProps) {
  const user = await requirePageUser();
  const params = await searchParams;
  const q = params.q?.trim() ?? '';
  const includeArchived = params.arsip === '1';
  const staff = isStaff(user);

  const modules = await prisma.module.findMany({
    where: {
      ...(includeArchived ? {} : { archivedAt: null }),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { code: { contains: q, mode: 'insensitive' } },
              { category: { contains: q, mode: 'insensitive' } }
            ]
          }
        : {})
    },
    include: {
      versions: {
        orderBy: { versionNo: 'desc' },
        take: 1,
        select: { versionNo: true, year: true, isActive: true, publishedAt: true }
      },
      workspaces: {
        where: { status: 'OPEN' },
        select: { id: true, title: true, status: true }
      },
      _count: { select: { versions: true } }
    },
    orderBy: [{ updatedAt: 'desc' }, { title: 'asc' }],
    take: 100
  });

  return (
    <PageContainer
      pageTitle='Modul Kursus'
      pageDescription='Repositori modul pembelajaran LepKom beserta seluruh versi yang pernah diterbitkan.'
      pageHeaderAction={
        staff ? (
          <Button render={<Link href='/dashboard/modules/new' />}>
            <Icons.add className='size-4' />
            Modul baru
          </Button>
        ) : undefined
      }
    >
      <div className='space-y-4'>
        <Card size='sm'>
          <CardContent className='px-1'>
            <form className='flex flex-col gap-3 sm:flex-row sm:items-center' method='get'>
              <div className='relative flex-1'>
                <Icons.search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2' />
                <Input
                  name='q'
                  defaultValue={q}
                  placeholder='Cari kode, judul, atau kategori modul...'
                  className='pl-8'
                />
              </div>
              {includeArchived && <input type='hidden' name='arsip' value='1' />}
              <Button type='submit' variant='secondary'>
                Cari
              </Button>
              <Button
                variant='outline'
                render={
                  <Link
                    href={
                      includeArchived
                        ? q
                          ? `/dashboard/modules?q=${encodeURIComponent(q)}`
                          : '/dashboard/modules'
                        : q
                          ? `/dashboard/modules?q=${encodeURIComponent(q)}&arsip=1`
                          : '/dashboard/modules?arsip=1'
                    }
                  />
                }
              >
                {includeArchived ? 'Sembunyikan arsip' : 'Tampilkan arsip'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {modules.length === 0 ? (
          <Card>
            <CardContent className='flex flex-col items-center gap-3 py-12 text-center'>
              <div className='bg-muted flex size-12 items-center justify-center rounded-xl'>
                <Icons.library className='text-muted-foreground size-5' />
              </div>
              <div>
                <p className='font-medium'>Belum ada modul yang cocok</p>
                <p className='text-muted-foreground mt-1 text-sm'>
                  {q
                    ? 'Coba kata kunci lain atau tampilkan arsip.'
                    : 'Mulai dengan membuat modul pertama.'}
                </p>
              </div>
              {staff && !q && (
                <Button render={<Link href='/dashboard/modules/new' />}>
                  <Icons.add className='size-4' />
                  Buat modul
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card className='overflow-hidden py-0'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode</TableHead>
                  <TableHead>Judul</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead>Versi terakhir</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Revisi terbuka</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {modules.map((module) => {
                  const latest = module.versions[0];
                  const open = module.workspaces[0];
                  return (
                    <TableRow key={module.id}>
                      <TableCell className='font-mono text-xs font-medium'>
                        <Link
                          href={`/dashboard/modules/${module.id}`}
                          className='hover:text-primary hover:underline'
                        >
                          {module.code}
                        </Link>
                      </TableCell>
                      <TableCell className='max-w-72'>
                        <Link
                          href={`/dashboard/modules/${module.id}`}
                          className='font-medium hover:underline'
                        >
                          {module.title}
                        </Link>
                        {module.archivedAt && (
                          <Badge variant='outline' className='ml-2'>
                            Diarsipkan
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className='text-muted-foreground text-sm'>
                        {module.category || '—'}
                      </TableCell>
                      <TableCell>
                        {latest ? (
                          <span className='text-sm'>
                            v{latest.versionNo} · {latest.year}
                            <span className='text-muted-foreground block text-xs'>
                              {formatDate(latest.publishedAt)}
                            </span>
                          </span>
                        ) : (
                          <span className='text-muted-foreground text-sm'>Belum ada versi</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {latest?.isActive ? (
                          <Badge>Digunakan</Badge>
                        ) : (
                          <Badge variant='outline'>Belum aktif</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {open ? (
                          <Link
                            href={`/dashboard/workspaces/${open.id}`}
                            className={cn('text-primary text-sm font-medium hover:underline')}
                          >
                            {workspaceStatusLabels[open.status]} · {open.title}
                          </Link>
                        ) : (
                          <span className='text-muted-foreground text-sm'>—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>
    </PageContainer>
  );
}
