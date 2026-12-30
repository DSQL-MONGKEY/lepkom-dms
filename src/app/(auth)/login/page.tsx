/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */
import { getServerUser } from '@/server/auth/session';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/features/auth/components/login-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Icons } from '@/components/icons';
import { isDevLoginEnabled } from '@/lib/env';
import Link from 'next/link';
import { Suspense } from 'react';

export const metadata = { title: 'Masuk' };

export default async function LoginPage() {
  const user = await getServerUser();
  if (user) redirect('/dashboard');
  const devLoginEnabled = isDevLoginEnabled();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Masuk ke ruang kerja</CardTitle>
        <CardDescription>Gunakan akun internal yang diberikan admin LepKom.</CardDescription>
      </CardHeader>
      <CardContent className='space-y-4'>
        <Suspense>
          <LoginForm />
        </Suspense>
        {devLoginEnabled && (
          <div className='space-y-2 border-t pt-4'>
            <Button variant='outline' className='w-full' render={<Link href='/dev-login' />}>
              <Icons.userPen className='size-4' />
              Login cepat developer
            </Button>
            <p className='text-muted-foreground text-center text-[11px]'>
              Pilih akun tanpa password. Hanya tersedia saat development.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
