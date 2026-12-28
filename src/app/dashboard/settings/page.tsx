import PageContainer from '@/components/layout/page-container';
import { ChangePasswordForm } from '@/features/settings/components/change-password-form';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { roleLabels } from '@/lib/labels';
import { requirePageUser } from '@/server/auth/session';

export const metadata = { title: 'Profil & Keamanan' };

export default async function SettingsPage() {
  const user = await requirePageUser();

  return (
    <PageContainer
      pageTitle='Profil & Keamanan'
      pageDescription='Informasi akun dan pengaturan password Anda.'
    >
      <div className='grid gap-6 lg:grid-cols-2'>
        <Card>
          <CardHeader>
            <CardTitle>Informasi akun</CardTitle>
            <CardDescription>Data ini dikelola oleh admin LepKom.</CardDescription>
          </CardHeader>
          <CardContent className='space-y-3 text-sm'>
            <div className='flex justify-between gap-3'>
              <span className='text-muted-foreground'>Nama</span>
              <span className='font-medium'>{user.name}</span>
            </div>
            <div className='flex justify-between gap-3'>
              <span className='text-muted-foreground'>Email</span>
              <span>{user.email}</span>
            </div>
            <div className='flex justify-between gap-3'>
              <span className='text-muted-foreground'>Role global</span>
              <Badge variant='outline'>{roleLabels[user.role] ?? user.role}</Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Ubah password</CardTitle>
            <CardDescription>
              Setelah password diubah, sesi di perangkat lain dicabut otomatis. Sesi saat ini tetap
              aktif.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChangePasswordForm />
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
