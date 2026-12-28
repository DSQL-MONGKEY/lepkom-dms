'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useAppForm } from '@/lib/form';
import { changePasswordSchema } from '@/lib/validation';
import { apiClient, errorMessage } from '@/lib/api-client';

export function ChangePasswordForm() {
  const [error, setError] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues: { currentPassword: '', newPassword: '' },
    validators: { onSubmit: changePasswordSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        await apiClient('/auth/change-password', {
          method: 'POST',
          body: JSON.stringify(value)
        });
        toast.success('Password berhasil diubah. Sesi di perangkat lain telah dicabut.');
        form.reset();
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
  });

  return (
    <form.AppForm>
      <form
        className='max-w-md space-y-4'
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
        <form.AppField name='currentPassword'>
          {(field) => (
            <field.TextField
              label='Password saat ini'
              type='password'
              autoComplete='current-password'
              required
            />
          )}
        </form.AppField>
        <form.AppField name='newPassword'>
          {(field) => (
            <field.TextField
              label='Password baru'
              type='password'
              autoComplete='new-password'
              description='Minimal 8 karakter.'
              required
            />
          )}
        </form.AppField>
        <form.SubmitButton>Ubah password</form.SubmitButton>
      </form>
    </form.AppForm>
  );
}
