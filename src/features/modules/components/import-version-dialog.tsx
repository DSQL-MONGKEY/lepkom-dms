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

const CURRENT_YEAR = new Date().getFullYear();

const importFormSchema = z.object({
  year: z.number().int().min(2000, 'Tahun tidak valid').max(2100, 'Tahun tidak valid'),
  changeSummary: z.string().trim().min(3, 'Ringkasan minimal 3 karakter').max(2000),
  makeActive: z.boolean(),
  parentVersionId: z.string()
});

export function ImportVersionDialog({
  moduleId,
  versions
}: {
  moduleId: string;
  versions: { id: string; versionNo: number; year: number; isActive: boolean }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues: {
      year: CURRENT_YEAR,
      changeSummary: '',
      makeActive: true,
      parentVersionId: '__none__'
    },
    validators: { onSubmit: importFormSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      if (!file) {
        setError('Pilih file modul (.docx, .doc, atau .pdf).');
        return;
      }
      try {
        const fileId = await uploadFile(file, 'VERSION');
        await apiClient(`/modules/${moduleId}/versions/import`, {
          method: 'POST',
          body: JSON.stringify({
            year: value.year,
            changeSummary: value.changeSummary,
            fileId,
            makeActive: value.makeActive,
            parentVersionId: value.parentVersionId === '__none__' ? null : value.parentVersionId
          })
        });
        toast.success('Versi historis berhasil diimpor');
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
      <DialogTrigger render={<Button variant='outline' />}>
        <Icons.upload className='size-4' />
        Impor versi historis
      </DialogTrigger>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>Impor versi historis</DialogTitle>
          <DialogDescription>
            Tambahkan versi lama atau arsip tanpa membuat workspace revisi. Versi tetap tercatat
            dalam riwayat.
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
            <form.AppField name='year'>
              {(field) => (
                <field.TextField label='Tahun edisi' type='number' min={2000} max={2100} required />
              )}
            </form.AppField>
            <form.AppField name='changeSummary'>
              {(field) => (
                <field.TextareaField
                  label='Ringkasan perubahan / catatan arsip'
                  placeholder='Contoh: Arsip modul edisi 2014'
                  rows={3}
                  required
                />
              )}
            </form.AppField>
            <div className='space-y-2'>
              <Label htmlFor='import-version-file'>File modul</Label>
              <Input
                id='import-version-file'
                type='file'
                accept='.docx,.doc,.pdf'
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
              <p className='text-muted-foreground text-xs'>
                Format .docx, .doc, atau .pdf. Maksimal ukuran mengikuti pengaturan server.
              </p>
            </div>
            <form.AppField name='parentVersionId'>
              {(field) => (
                <field.SelectField
                  label='Versi induk (opsional)'
                  description='Pilih versi asal bila arsip ini merupakan turunan dari versi lain. Biarkan kosong untuk arsip yang berdiri sendiri.'
                  options={[
                    { value: '__none__', label: 'Tidak ada — arsip mandiri' },
                    ...versions.map((version) => ({
                      value: version.id,
                      label: `v${version.versionNo} · ${version.year}${version.isActive ? ' · aktif' : ''}`
                    }))
                  ]}
                />
              )}
            </form.AppField>
            <form.AppField name='makeActive'>
              {(field) => (
                <field.SwitchField
                  label='Jadikan versi aktif'
                  description='Matikan bila versi ini hanya arsip dan bukan versi yang sedang digunakan.'
                />
              )}
            </form.AppField>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setOpen(false)}>
                Batal
              </Button>
              <form.SubmitButton>Impor versi</form.SubmitButton>
            </DialogFooter>
          </form>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  );
}
