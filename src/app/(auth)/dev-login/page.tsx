import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { isDevLoginEnabled } from '@/lib/env';
import { getServerUser } from '@/server/auth/session';
import { DevLoginList } from '@/features/auth/components/dev-login-list';
import { notFound, redirect } from 'next/navigation';

export const metadata = { title: 'Dev Login' };

export default async function DevLoginPage() {
  if (!isDevLoginEnabled()) notFound();

  const user = await getServerUser();
  if (user) redirect('/dashboard');

  const users = await prisma.user.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, name: true, email: true, role: true },
    orderBy: [{ role: 'asc' }, { name: 'asc' }]
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Login cepat developer</CardTitle>
        <CardDescription>
          Pilih akun aktif untuk langsung masuk tanpa password. Fitur ini hanya tersedia saat
          development.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DevLoginList users={users} />
      </CardContent>
    </Card>
  );
}
