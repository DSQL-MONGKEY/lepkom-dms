'use client';

import { useAppForm } from '@/lib/form';
import { forgotPasswordSchema } from '@/lib/validation';
import { errorMessage, publicApi } from '@/lib/api-client';
import { useState } from 'react';
import { Icons } from '@/components/icons';

export function ForgotPasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const form = useAppForm({
    defaultValues: { email: '' },
    validators: { onSubmit: forgotPasswordSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        await publicApi('/auth/forgot-password', { method: 'POST', body: JSON.stringify(value) });
        setSent(true);
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
  });

  if (sent) {
    return (
      <div className='bg-primary/5 space-y-3 rounded-xl border p-4 text-sm'>
        <div className='flex items-center gap-2 font-medium'>
          <Icons.circleCheck className='size-4' />
          Periksa email Anda
        </div>
        <p className='text-muted-foreground'>
          Jika email terdaftar sebagai akun aktif, tautan pengaturan ulang password sudah dikirim.
          Tautan berlaku terbatas.
        </p>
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
        <form.AppField name='email'>
          {(field) => (
            <field.TextField
              label='Email terdaftar'
              type='email'
              autoComplete='email'
              placeholder='nama@lepkom.local'
              required
            />
          )}
        </form.AppField>
        <form.SubmitButton className='w-full'>Kirim tautan reset</form.SubmitButton>
      </form>
    </form.AppForm>
  );
}
