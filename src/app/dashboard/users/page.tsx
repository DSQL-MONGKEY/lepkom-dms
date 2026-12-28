import PageContainer from '@/components/layout/page-container';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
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
import { formatDateTime, roleLabels } from '@/lib/labels';
import { requirePageAdmin } from '@/server/auth/session';
import { InviteUserDialog } from '@/features/users/components/invite-user-dialog';
import { UserActions } from '@/features/users/components/user-actions';

export const metadata = { title: 'Pengguna' };

const statusLabels: Record<string, string> = {
  INVITED: 'Menunggu undangan',
  ACTIVE: 'Aktif',
  SUSPENDED: 'Nonaktif'
};

export default async function UsersPage() {
  const admin = await requirePageAdmin();
  const users = await prisma.user.findMany({
    orderBy: [{ status: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      createdAt: true,
      lastLoginAt: true,
      _count: { select: { memberships: true } }
    }
  });

  return (
    <PageContainer
      pageTitle='Pengguna'
      pageDescription='Kelola akun internal staff, asisten, dan admin. Tidak ada pendaftaran publik.'
      pageHeaderAction={<InviteUserDialog />}
    >
      <Card className='overflow-hidden py-0'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Workspace</TableHead>
              <TableHead>Login terakhir</TableHead>
              <TableHead className='text-right'>Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell className='font-medium'>
                  {user.name}
                  {user.id === admin.id && (
                    <Badge variant='outline' className='ml-2'>
                      Anda
                    </Badge>
                  )}
                </TableCell>
                <TableCell className='text-muted-foreground text-sm'>{user.email}</TableCell>
                <TableCell>
                  <Badge variant='outline'>{roleLabels[user.role] ?? user.role}</Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={user.status === 'ACTIVE' ? 'secondary' : 'outline'}>
                    {statusLabels[user.status] ?? user.status}
                  </Badge>
                </TableCell>
                <TableCell className='text-sm tabular-nums'>{user._count.memberships}</TableCell>
                <TableCell className='text-muted-foreground text-sm'>
                  {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Belum pernah'}
                </TableCell>
                <TableCell>
                  <div className='flex justify-end gap-2'>
                    <UserActions user={user} currentUserId={admin.id} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <p className='text-muted-foreground mt-3 flex items-center gap-2 text-xs'>
        <Icons.info className='size-3.5' />
        Nonaktifkan akun alih-alih menghapus agar jejak audit dan riwayat pekerjaan tetap utuh.
      </p>
    </PageContainer>
  );
}
