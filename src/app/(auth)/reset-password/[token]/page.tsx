/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */
import { getResetTokenInfo } from '@/server/auth/service';
import { ResetPasswordForm } from '@/features/auth/components/reset-password-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Icons } from '@/components/icons';
import { getServerUser } from '@/server/auth/session';
import { redirect } from 'next/navigation';

export const metadata = { title: 'Atur Ulang Password' };

export default async function ResetPasswordPage({
  params
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const user = await getServerUser();
  if (user) redirect('/dashboard');
  const info = await getResetTokenInfo(token);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Atur ulang password</CardTitle>
        <CardDescription>
          {info
            ? `Untuk ${info.name} (${info.email})`
            : 'Tautan reset password tidak dapat digunakan.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {info ? (
          <ResetPasswordForm token={token} />
        ) : (
          <div className='space-y-4'>
            <p className='text-muted-foreground text-sm'>
              Tautan ini tidak valid, sudah digunakan, atau sudah kedaluwarsa. Minta admin mengirim
              tautan baru.
            </p>
            <Button render={<Link href='/forgot-password' />} variant='outline' className='w-full'>
              <Icons.refresh className='mr-2 size-4' />
              Minta tautan baru
            </Button>
          </div>
        )}
        <p className='text-muted-foreground mt-4 text-center text-sm'>
          <Link href='/login' className='text-primary font-medium hover:underline'>
            Kembali ke halaman masuk
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
