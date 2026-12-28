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

const shareFormSchema = z.object({
  mode: z.enum(['PINNED', 'LATEST']),
  versionId: z.string(),
  allowDownload: z.boolean(),
  expiresAt: z.string()
});

type VersionOption = { id: string; versionNo: number; year: number; isActive: boolean };

export function CreateShareDialog({
  moduleId,
  versions
}: {
  moduleId: string;
  versions: VersionOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const defaultVersionId =
    versions.find((version) => version.isActive)?.id ?? versions[0]?.id ?? '';

  const form = useAppForm({
    defaultValues: {
      mode: 'PINNED' as 'PINNED' | 'LATEST',
      versionId: defaultVersionId,
      allowDownload: false,
      expiresAt: ''
    },
    validators: { onSubmit: shareFormSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      if (value.mode === 'PINNED' && !value.versionId) {
        setError('Pilih versi yang akan dibagikan.');
        return;
      }
      try {
        const result = await apiClient<{ share: { url: string } }>(`/modules/${moduleId}/shares`, {
          method: 'POST',
          body: JSON.stringify({
            mode: value.mode,
            versionId: value.mode === 'PINNED' ? value.versionId : null,
            allowDownload: value.allowDownload,
            expiresAt: value.expiresAt
              ? new Date(`${value.expiresAt}T23:59:59+07:00`).toISOString()
              : null
          })
        });
        setCreatedUrl(result.share.url);
        setCopied(false);
        toast.success('Link publik dibuat');
        router.refresh();
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
  });

  async function copyUrl() {
    if (!createdUrl) return;
    try {
      await navigator.clipboard.writeText(createdUrl);
      setCopied(true);
      toast.success('Link disalin');
    } catch {
      toast.error('Gagal menyalin otomatis; salin manual dari kolom link.');
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setCreatedUrl(null);
      setError(null);
      setCopied(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button />}>
        <Icons.share className='size-4' />
        Bagikan link publik
      </DialogTrigger>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>Bagikan modul ke publik</DialogTitle>
          <DialogDescription>
            Link publik hanya menampilkan dokumen yang sudah diterbitkan. Tidak ada akses ke
            workspace draft.
          </DialogDescription>
        </DialogHeader>

        {createdUrl ? (
          <div className='space-y-4'>
            <div className='bg-primary/5 space-y-2 rounded-xl border p-4'>
              <p className='flex items-center gap-2 text-sm font-medium'>
                <Icons.circleCheck className='size-4' />
                Link publik berhasil dibuat
              </p>
              <p className='text-muted-foreground text-xs'>
                Salin sekarang. Demi keamanan, link lengkap tidak dapat ditampilkan kembali setelah
                dialog ditutup.
              </p>
              <div className='flex gap-2'>
                <Input
                  readOnly
                  value={createdUrl}
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Button type='button' variant='outline' onClick={copyUrl}>
                  <Icons.copy className='size-4' />
                  {copied ? 'Tersalin' : 'Salin'}
                </Button>
              </div>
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
              <form.AppField name='mode'>
                {(field) => (
                  <field.SelectField
                    label='Jenis link'
                    options={[
                      { value: 'PINNED', label: 'Terpin ke versi tertentu (disarankan)' },
                      { value: 'LATEST', label: 'Selalu tampilkan versi aktif terbaru' }
                    ]}
                  />
                )}
              </form.AppField>
              <form.AppField name='versionId'>
                {(field) => (
                  <field.SelectField
                    label='Versi yang dibagikan (untuk mode terpin)'
                    options={versions.map((version) => ({
                      value: version.id,
                      label: `Versi ${version.versionNo} · ${version.year}${version.isActive ? ' · aktif' : ''}`
                    }))}
                  />
                )}
              </form.AppField>
              <form.AppField name='expiresAt'>
                {(field) => (
                  <field.TextField
                    label='Berlaku sampai (opsional)'
                    type='date'
                    description='Kosongkan bila link tidak memiliki masa berlaku.'
                  />
                )}
              </form.AppField>
              <form.AppField name='allowDownload'>
                {(field) => (
                  <field.CheckboxField
                    label='Izinkan unduh file asli'
                    description='Tanpa opsi ini, publik hanya dapat melihat preview PDF.'
                  />
                )}
              </form.AppField>
              <DialogFooter>
                <Button type='button' variant='outline' onClick={() => handleOpenChange(false)}>
                  Batal
                </Button>
                <form.SubmitButton>Buat link</form.SubmitButton>
              </DialogFooter>
            </form>
          </form.AppForm>
        )}
      </DialogContent>
    </Dialog>
  );
}
