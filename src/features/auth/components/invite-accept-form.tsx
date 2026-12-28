'use client';
/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */

import { useAppForm } from '@/lib/form';
import { passwordFormSchema } from '@/lib/validation';
import { errorMessage, publicApi } from '@/lib/api-client';
import { useState } from 'react';
import { Icons } from '@/components/icons';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export function InviteAcceptForm({ token }: { token: string }) {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const form = useAppForm({
    defaultValues: { password: '' },
    validators: { onSubmit: passwordFormSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        await publicApi('/auth/accept-invite', {
          method: 'POST',
          body: JSON.stringify({ token, password: value.password })
        });
        setDone(true);
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
  });

  if (done) {
    return (
      <div className='space-y-4'>
        <div className='bg-primary/5 flex gap-2 rounded-xl border p-4 text-sm'>
          <Icons.circleCheck className='mt-0.5 size-4 shrink-0' />
          <div>
            <p className='font-medium'>Akun aktif</p>
            <p className='text-muted-foreground'>
              Password sudah disimpan. Silakan masuk ke ruang kerja.
            </p>
          </div>
        </div>
        <Button className='w-full' render={<Link href='/login' />}>
          Masuk sekarang
        </Button>
      </div>
    );
  }

  return (
    <form.AppForm>
      <form
        className='space-y-4'
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void form.handleSubmit();
        }}
      >
        {error && (
          <div
            role='alert'
            className='bg-destructive/10 text-destructive rounded-lg px-3 py-2 text-sm'
          >
            {error}
          </div>
        )}
        <form.AppField name='password'>
          {(field) => (
            <field.TextField
              label='Password'
              type='password'
              autoComplete='new-password'
              description='Minimal 8 karakter.'
              required
            />
          )}
        </form.AppField>
        <form.SubmitButton className='w-full'>Aktifkan akun</form.SubmitButton>
      </form>
    </form.AppForm>
  );
}
