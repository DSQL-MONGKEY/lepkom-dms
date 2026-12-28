import { getServerUser } from '@/server/auth/session';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/features/auth/components/login-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Suspense } from 'react';

export const metadata = { title: 'Masuk' };

export default async function LoginPage() {
  const user = await getServerUser();
  if (user) redirect('/dashboard');

  return (
    <Card>
      <CardHeader>
        <CardTitle>Masuk ke ruang kerja</CardTitle>
        <CardDescription>Gunakan akun internal yang diberikan admin LepKom.</CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense>
          <LoginForm />
        </Suspense>
      </CardContent>
    </Card>
  );
}
