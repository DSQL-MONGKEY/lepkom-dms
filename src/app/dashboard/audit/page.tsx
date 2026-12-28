import PageContainer from '@/components/layout/page-container';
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
import { redirect } from 'next/navigation';

export const metadata = { title: 'Jejak Audit' };

export default async function AuditPage() {
  const user = await requirePageUser();
  if (!isStaff(user)) redirect('/dashboard');

  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 250,
    include: { actor: { select: { name: true, email: true } } }
  });

  return (
    <PageContainer
      pageTitle='Jejak Audit'
      pageDescription='Catatan kronologis aksi penting: publikasi, approval, perubahan akses, dan share publik.'
    >
      <Card className='overflow-hidden py-0'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Waktu</TableHead>
              <TableHead>Aktor</TableHead>
              <TableHead>Aksi</TableHead>
              <TableHead>Entitas</TableHead>
              <TableHead>Detail</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className='text-muted-foreground py-10 text-center text-sm'>
                  Belum ada catatan audit.
                </TableCell>
              </TableRow>
            ) : (
              logs.map((log) => (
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
                  <TableCell className='font-mono text-xs'>{log.action}</TableCell>
                  <TableCell className='text-xs'>
                    <span className='block'>{log.entityType}</span>
                    <span className='text-muted-foreground font-mono'>
                      {log.entityId.slice(0, 12)}…
                    </span>
                  </TableCell>
                  <TableCell className='text-muted-foreground max-w-96 font-mono text-[11px] break-all whitespace-normal'>
                    {log.metadata ? JSON.stringify(log.metadata) : '—'}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </PageContainer>
  );
}
