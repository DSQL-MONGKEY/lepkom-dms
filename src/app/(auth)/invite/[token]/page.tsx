/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */
import { getInviteByToken } from '@/server/auth/service';
import { InviteAcceptForm } from '@/features/auth/components/invite-accept-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Icons } from '@/components/icons';

export const metadata = { title: 'Terima Undangan' };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await getInviteByToken(token);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Terima undangan</CardTitle>
        <CardDescription>
          {invite
            ? `Halo ${invite.name}, atur password untuk akun ${invite.email}.`
            : 'Undangan ini tidak dapat digunakan.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {invite ? (
          <InviteAcceptForm token={token} />
        ) : (
          <div className='space-y-4'>
            <p className='text-muted-foreground text-sm'>
              Tautan undangan tidak valid, sudah digunakan, atau sudah kedaluwarsa. Hubungi admin
              LepKom untuk undangan baru.
            </p>
            <Button render={<Link href='/login' />} variant='outline' className='w-full'>
              <Icons.login className='mr-2 size-4' />
              Ke halaman masuk
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
