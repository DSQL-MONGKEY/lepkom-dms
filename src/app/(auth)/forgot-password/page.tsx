import { ForgotPasswordForm } from '@/features/auth/components/forgot-password-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import Link from 'next/link';

export const metadata = { title: 'Lupa Password' };

export default function ForgotPasswordPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Lupa password</CardTitle>
        <CardDescription>
          Kami akan mengirim tautan pengaturan ulang ke email terdaftar.
        </CardDescription>
      </CardHeader>
      <CardContent className='space-y-4'>
        <ForgotPasswordForm />
        <p className='text-muted-foreground text-center text-sm'>
          Ingat password?{' '}
          <Link href='/login' className='text-primary font-medium hover:underline'>
            Kembali masuk
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
