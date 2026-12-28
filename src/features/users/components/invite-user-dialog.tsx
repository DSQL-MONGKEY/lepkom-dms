'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { toast } from 'sonner';
import { useAppForm } from '@/lib/form';
import { apiClient, errorMessage } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Icons } from '@/components/icons';

const inviteFormSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email('Email tidak valid')),
  role: z.enum(['ADMIN', 'STAFF', 'ASSISTANT'])
});

export function InviteUserDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);
  const [copied, setCopied] = useState(false);

  const form = useAppForm({
    defaultValues: { name: '', email: '', role: 'ASSISTANT' as 'ADMIN' | 'STAFF' | 'ASSISTANT' },
    validators: { onSubmit: inviteFormSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        const result = await apiClient<{ inviteUrl: string; emailSent: boolean }>('/users/invite', {
          method: 'POST',
          body: JSON.stringify(value)
        });
        setInviteUrl(result.inviteUrl);
        setEmailSent(result.emailSent);
        setCopied(false);
        form.reset();
        router.refresh();
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
  });

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setInviteUrl(null);
      setError(null);
      setCopied(false);
    }
  }

  async function copyInviteUrl() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast.success('Link undangan disalin');
    } catch {
      toast.error('Gagal menyalin otomatis; salin manual dari kolom link.');
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button />}>
        <Icons.userPlus className='size-4' />
        Undang pengguna
      </DialogTrigger>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>Undang pengguna internal</DialogTitle>
          <DialogDescription>
            Pengguna akan menerima tautan untuk mengatur password. Tidak ada pendaftaran publik.
          </DialogDescription>
        </DialogHeader>

        {inviteUrl ? (
          <div className='space-y-4'>
            <div className='bg-primary/5 space-y-2 rounded-xl border p-4'>
              <p className='flex items-center gap-2 text-sm font-medium'>
                <Icons.circleCheck className='size-4' />
                Undangan dibuat
              </p>
              <p className='text-muted-foreground text-xs'>
                {emailSent
                  ? 'Email undangan sudah dikirim. Anda juga dapat menyalin tautan berikut sebagai cadangan.'
                  : 'SMTP belum dikonfigurasi atau pengiriman gagal. Salin tautan ini dan kirimkan langsung kepada pengguna.'}
              </p>
              <div className='flex gap-2'>
                <Input
                  readOnly
                  value={inviteUrl}
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Button type='button' variant='outline' onClick={copyInviteUrl}>
                  <Icons.copy className='size-4' />
                  {copied ? 'Tersalin' : 'Salin'}
                </Button>
              </div>
              <p className='text-muted-foreground text-xs'>
                Tautan hanya ditampilkan sekarang dan akan kedaluwarsa otomatis.
              </p>
            </div>
            <DialogFooter>
              <Button type='button' onClick={() => handleOpenChange(false)}>
                Selesai
              </Button>
            </DialogFooter>
          </div>
        ) : (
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
              <form.AppField name='name'>
                {(field) => <field.TextField label='Nama lengkap' required />}
              </form.AppField>
              <form.AppField name='email'>
                {(field) => <field.TextField label='Email' type='email' required />}
              </form.AppField>
              <form.AppField name='role'>
                {(field) => (
                  <field.SelectField
                    label='Role global'
                    description='Staff dan admin dapat menyetujui; asisten hanya mengerjakan item yang ditugaskan.'
                    options={[
                      { value: 'ASSISTANT', label: 'Asisten' },
                      { value: 'STAFF', label: 'Staff' },
                      { value: 'ADMIN', label: 'Admin' }
                    ]}
                  />
                )}
              </form.AppField>
              <DialogFooter>
                <Button type='button' variant='outline' onClick={() => handleOpenChange(false)}>
                  Batal
                </Button>
                <form.SubmitButton>Buat undangan</form.SubmitButton>
              </DialogFooter>
            </form>
          </form.AppForm>
        )}
      </DialogContent>
    </Dialog>
  );
}
