'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Icons } from '@/components/icons';
import { roleLabels } from '@/lib/labels';
import { errorMessage, publicApi, setAccessToken } from '@/lib/api-client';

type DevUser = {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'STAFF' | 'ASSISTANT';
};

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'LK'
  );
}

export function DevLoginList({ users }: { users: DevUser[] }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loginAs(userId: string) {
    setError(null);
    setPendingId(userId);
    try {
      const result = await publicApi<{ accessToken: string }>('/auth/dev-login', {
        method: 'POST',
        body: JSON.stringify({ userId })
      });
      setAccessToken(result.accessToken);
      router.replace('/dashboard');
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
      setPendingId(null);
    }
  }

  return (
    <div className='space-y-4'>
      {error && (
        <div
          role='alert'
          className='bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm'
        >
          <Icons.warning className='mt-0.5 size-4 shrink-0' />
          <span>{error}</span>
        </div>
      )}

      {users.length === 0 ? (
        <div className='bg-muted/40 rounded-xl border p-4 text-sm'>
          <p className='font-medium'>Belum ada user aktif</p>
          <p className='text-muted-foreground mt-1 text-xs leading-relaxed'>
            Buat admin pertama dengan <code className='font-mono'>bun run db:bootstrap-admin</code>{' '}
            atau jalankan <code className='font-mono'>bun run db:seed:e2e</code> untuk mengisi akun
            uji.
          </p>
        </div>
      ) : (
        <ul className='space-y-2'>
          {users.map((user) => {
            const pending = pendingId === user.id;
            return (
              <li key={user.id}>
                <button
                  type='button'
                  onClick={() => loginAs(user.id)}
                  disabled={pendingId !== null}
                  className='group hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-ring/50 flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-3 disabled:cursor-wait disabled:opacity-60'
                >
                  <span className='bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold'>
                    {initials(user.name)}
                  </span>
                  <span className='min-w-0 flex-1'>
                    <span className='block truncate text-sm font-medium'>{user.name}</span>
                    <span className='text-muted-foreground block truncate text-xs'>
                      {user.email}
                    </span>
                  </span>
                  <Badge variant='outline' className='hidden sm:inline-flex'>
                    {roleLabels[user.role] ?? user.role}
                  </Badge>
                  {pending ? (
                    <Icons.spinner className='text-muted-foreground size-4 shrink-0 animate-spin' />
                  ) : (
                    <Icons.arrowRight className='text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5' />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className='text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs'>
        <Link href='/login' className='hover:text-foreground inline-flex items-center gap-1.5'>
          <Icons.arrowLeft className='size-3.5' />
          Kembali ke login password
        </Link>
        <span>Hanya aktif di development</span>
      </div>
    </div>
  );
}
