'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { toast } from 'sonner';
import { useAppForm } from '@/lib/form';
import { apiClient, errorMessage, uploadFile } from '@/lib/api-client';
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
import { Label } from '@/components/ui/label';
import { Icons } from '@/components/icons';
import { ConfirmButton } from '@/components/confirm-button';

const candidateSchema = z.object({
  note: z.string().trim().min(3, 'Ringkasan perubahan minimal 3 karakter').max(4000)
});

export function UploadCandidateDialog({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues: { note: '' },
    validators: { onSubmit: candidateSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      if (!file) {
        setError('Pilih file final (.docx atau .pdf).');
        return;
      }
      try {
        const fileId = await uploadFile(file, 'RELEASE_CANDIDATE');
        await apiClient(`/workspaces/${workspaceId}/candidates`, {
          method: 'POST',
          body: JSON.stringify({ fileId, note: value.note })
        });
        toast.success('Kandidat rilis disimpan');
        setOpen(false);
        setFile(null);
        form.reset();
        router.refresh();
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Icons.upload className='size-4' />
        Unggah file final
      </DialogTrigger>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>Unggah kandidat rilis</DialogTitle>
          <DialogDescription>
            File final yang sudah digabung dan diperiksa. Semua item wajib harus sudah disetujui.
            File akan dikunci saat versi diterbitkan.
          </DialogDescription>
        </DialogHeader>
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
            <div className='space-y-2'>
              <Label htmlFor='candidate-file'>File final</Label>
              <Input
                id='candidate-file'
                type='file'
                accept='.docx,.pdf'
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
              <p className='text-muted-foreground text-xs'>Format .docx atau .pdf.</p>
            </div>
            <form.AppField name='note'>
              {(field) => (
                <field.TextareaField
                  label='Ringkasan perubahan untuk versi ini'
                  placeholder='Contoh: Pembaruan studi kasus dan penyesuaian urutan bab 2 untuk edisi 2026.'
                  rows={4}
                  required
                />
              )}
            </form.AppField>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setOpen(false)}>
                Batal
              </Button>
              <form.SubmitButton>Unggah kandidat</form.SubmitButton>
            </DialogFooter>
          </form>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  );
}

export function PublishWorkspaceButton({
  workspaceId,
  versionNo
}: {
  workspaceId: string;
  versionNo: number;
}) {
  const router = useRouter();
  return (
    <ConfirmButton
      title={`Merge & terbitkan versi ${versionNo}?`}
      description={`Merge request akan digabung menjadi commit v${versionNo} yang permanen dan aktif, menggantikan versi aktif sebelumnya.`}
      confirmLabel={`Merge & terbitkan v${versionNo}`}
      variant='default'
      size='default'
      onConfirm={async () => {
        const result = await apiClient<{ version: { id: string } }>(
          `/workspaces/${workspaceId}/publish`,
          {
            method: 'POST'
          }
        );
        toast.success(`MR digabung menjadi v${versionNo}`);
        router.push(`/dashboard/versions/${result.version.id}`);
        router.refresh();
      }}
    >
      <Icons.gitMerge className='size-4' />
      Merge & terbitkan v{versionNo}
    </ConfirmButton>
  );
}

export function CancelWorkspaceButton({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      title='Tutup MR ini tanpa merge?'
      description='Merge request ditutup tanpa menghasilkan versi baru. Riwayat commit dan review tetap tersimpan, tetapi tidak dapat dilanjutkan.'
      confirmLabel='Tutup MR'
      variant='destructive'
      size='sm'
      onConfirm={async () => {
        await apiClient(`/workspaces/${workspaceId}/cancel`, { method: 'POST' });
        toast.success('MR ditutup tanpa merge');
        router.refresh();
      }}
    >
      <Icons.close className='size-4' />
      Tutup MR
    </ConfirmButton>
  );
}
