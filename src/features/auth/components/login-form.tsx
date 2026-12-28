'use client';

import { useAppForm } from '@/lib/form';
import { loginSchema } from '@/lib/validation';
import { errorMessage, publicApi, setAccessToken } from '@/lib/api-client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Link from 'next/link';

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues: { email: '', password: '' },
    validators: { onSubmit: loginSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        const result = await publicApi<{ accessToken: string }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify(value)
        });
        setAccessToken(result.accessToken);
        router.replace('/dashboard');
        router.refresh();
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
  });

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
              label='Email'
              type='email'
              autoComplete='email'
              placeholder='nama@lepkom.local'
              required
            />
          )}
        </form.AppField>
        <form.AppField name='password'>
          {(field) => (
            <field.TextField
              label='Password'
              type='password'
              autoComplete='current-password'
              required
            />
          )}
        </form.AppField>
        <form.SubmitButton className='w-full'>Masuk</form.SubmitButton>
        <div className='text-center'>
          <Link
            href='/forgot-password'
            className='text-muted-foreground hover:text-foreground text-sm'
          >
            Lupa password?
          </Link>
        </div>
      </form>
    </form.AppForm>
  );
}
