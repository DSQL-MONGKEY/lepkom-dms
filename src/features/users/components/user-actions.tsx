'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { apiClient, errorMessage } from '@/lib/api-client';
import { roleLabels } from '@/lib/labels';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Icons } from '@/components/icons';
import { ConfirmButton } from '@/components/confirm-button';

type UserRow = {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'STAFF' | 'ASSISTANT';
  status: 'INVITED' | 'ACTIVE' | 'SUSPENDED';
};

export function UserActions({ user, currentUserId }: { user: UserRow; currentUserId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [resetUrl, setResetUrl] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const isSelf = user.id === currentUserId;

  function update(payload: { role?: UserRow['role']; status?: 'ACTIVE' | 'SUSPENDED' }) {
    startTransition(async () => {
      try {
        await apiClient(`/users/${user.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        toast.success('Pengguna diperbarui');
        router.refresh();
      } catch (caught) {
        toast.error(errorMessage(caught));
      }
    });
  }

  async function resendInvite() {
    startTransition(async () => {
      try {
        const result = await apiClient<{ inviteUrl: string; emailSent: boolean }>('/users/invite', {
          method: 'POST',
          body: JSON.stringify({ name: user.name, email: user.email, role: user.role })
        });
        setResetUrl(result.inviteUrl);
        toast.success(
          result.emailSent ? 'Undangan dikirim ulang' : 'Undangan baru dibuat; salin tautannya'
        );
        router.refresh();
      } catch (caught) {
        toast.error(errorMessage(caught));
      }
    });
  }

  async function createResetLink() {
    setResetLoading(true);
    try {
      const result = await apiClient<{ resetUrl: string; emailSent: boolean }>(
        `/users/${user.id}/reset-link`,
        {
          method: 'POST'
        }
      );
      setResetUrl(result.resetUrl);
      setCopied(false);
      toast.success(
        result.emailSent
          ? 'Tautan reset dikirim ke email'
          : 'Tautan reset dibuat; salin dan kirim manual'
      );
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setResetLoading(false);
    }
  }

  async function copyResetUrl() {
    if (!resetUrl) return;
    try {
      await navigator.clipboard.writeText(resetUrl);
      setCopied(true);
      toast.success('Tautan disalin');
    } catch {
      toast.error('Gagal menyalin otomatis; salin manual.');
    }
  }

  return (
    <>
      {user.status === 'INVITED' ? (
        <Button size='sm' variant='outline' onClick={resendInvite} disabled={pending}>
          <Icons.refresh className='size-4' />
          {pending ? 'Memproses...' : 'Buat ulang undangan'}
        </Button>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button size='icon-sm' variant='ghost' aria-label='Aksi pengguna' />}
          >
            <Icons.ellipsis />
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end' className='w-56'>
            <DropdownMenuLabel>Aksi pengguna</DropdownMenuLabel>
            <DropdownMenuGroup>
              {(['ADMIN', 'STAFF', 'ASSISTANT'] as const).map((role) => (
                <DropdownMenuItem
                  key={role}
                  disabled={pending || user.role === role || (isSelf && role !== 'ADMIN')}
                  onClick={() => update({ role })}
                >
                  {user.role === role ? (
                    <Icons.check className='mr-2 size-4' />
                  ) : (
                    <span className='mr-2 size-4' />
                  )}
                  Jadikan {roleLabels[role]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                onClick={createResetLink}
                disabled={resetLoading || user.status !== 'ACTIVE'}
              >
                <Icons.lock className='mr-2 size-4' />
                {resetLoading ? 'Membuat...' : 'Buat tautan reset password'}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {user.status === 'ACTIVE' && !isSelf && (
        <ConfirmButton
          variant='outline'
          title='Nonaktifkan pengguna?'
          description={`${user.name} tidak akan dapat login dan semua sesinya dicabut. Riwayat pekerjaan tetap tersimpan.`}
          confirmLabel='Nonaktifkan'
          onConfirm={async () => {
            await apiClient(`/users/${user.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'SUSPENDED' })
            });
            toast.success('Pengguna dinonaktifkan');
            router.refresh();
          }}
        >
          Nonaktifkan
        </ConfirmButton>
      )}
      {user.status === 'SUSPENDED' && (
        <ConfirmButton
          variant='outline'
          title='Aktifkan kembali pengguna?'
          description={`${user.name} akan dapat login kembali menggunakan password yang sama atau tautan reset baru.`}
          confirmLabel='Aktifkan'
          onConfirm={async () => {
            await apiClient(`/users/${user.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'ACTIVE' })
            });
            toast.success('Pengguna diaktifkan kembali');
            router.refresh();
          }}
        >
          Aktifkan
        </ConfirmButton>
      )}

      <Dialog open={Boolean(resetUrl)} onOpenChange={(open) => !open && setResetUrl(null)}>
        <DialogContent className='sm:max-w-lg'>
          <DialogHeader>
            <DialogTitle>Tautan akses untuk {user.name}</DialogTitle>
            <DialogDescription>
              Tautan hanya ditampilkan sekali. Kirim melalui kanal internal yang aman. Tautan akan
              kedaluwarsa otomatis.
            </DialogDescription>
          </DialogHeader>
          <div className='flex gap-2'>
            <Input
              readOnly
              value={resetUrl ?? ''}
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button type='button' variant='outline' onClick={copyResetUrl}>
              <Icons.copy className='size-4' />
              {copied ? 'Tersalin' : 'Salin'}
            </Button>
          </div>
          <DialogFooter>
            <Button type='button' onClick={() => setResetUrl(null)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
