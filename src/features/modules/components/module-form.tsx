'use client';
/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */

import { useAppForm } from '@/lib/form';
import { z } from 'zod';
import { apiClient, errorMessage } from '@/lib/api-client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Icons } from '@/components/icons';
import Link from 'next/link';

const moduleFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Kode minimal 2 karakter')
    .max(40)
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9._-]*$/,
      'Kode hanya boleh huruf, angka, titik, underscore, dan strip'
    ),
  title: z.string().trim().min(3, 'Judul minimal 3 karakter').max(180),
  category: z.string().max(100),
  description: z.string().max(4000)
});

type ModuleFormValues = {
  code: string;
  title: string;
  category: string;
  description: string;
};

export function ModuleForm({
  initialData
}: {
  initialData?: {
    id: string;
    code: string;
    title: string;
    category: string | null;
    description: string | null;
  };
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(initialData);

  const form = useAppForm({
    defaultValues: {
      code: initialData?.code ?? '',
      title: initialData?.title ?? '',
      category: initialData?.category ?? '',
      description: initialData?.description ?? ''
    } as ModuleFormValues,
    validators: { onSubmit: moduleFormSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        const payload = {
          code: value.code,
          title: value.title,
          category: value.category.trim() || null,
          description: value.description.trim() || null
        };
        if (isEdit && initialData) {
          await apiClient(`/modules/${initialData.id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload)
          });
          toast.success('Modul diperbarui');
          router.push(`/dashboard/modules/${initialData.id}`);
        } else {
          const result = await apiClient<{ module: { id: string } }>('/modules', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          toast.success('Modul dibuat');
          router.push(`/dashboard/modules/${result.module.id}`);
        }
        router.refresh();
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
  });

  return (
    <Card className='overflow-visible'>
      <CardHeader className='border-b'>
        <div className='flex items-start gap-3'>
          <div className='bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl'>
            <Icons.library className='size-5' />
          </div>
          <div>
            <CardTitle>{isEdit ? 'Ubah identitas modul' : 'Identitas modul'}</CardTitle>
            <CardDescription className='mt-1'>
              {isEdit
                ? 'Perubahan di sini hanya memperbarui identitas modul, bukan isi snapshot versi yang sudah terbit.'
                : 'Isi nama dan kode yang akan dipakai sebagai rujukan modul di seluruh riwayat versi.'}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className='pt-5'>
        <form.AppForm>
          <form
            className='space-y-6'
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void form.handleSubmit();
            }}
          >
            {error && (
              <div
                role='alert'
                className='bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm'
              >
                <Icons.warning className='mt-0.5 size-4 shrink-0' />
                <span>{error}</span>
              </div>
            )}

            <div className='grid gap-5 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]'>
              <form.AppField name='code'>
                {(field) => (
                  <field.TextField
                    label='Kode modul'
                    placeholder='MK-001'
                    description='Unik dan tidak dapat dipakai modul lain.'
                    autoComplete='off'
                    className='font-mono text-sm'
                    required
                  />
                )}
              </form.AppField>
              <form.AppField name='title'>
                {(field) => (
                  <field.TextField label='Judul modul' placeholder='Dasar Pemrograman' required />
                )}
              </form.AppField>
            </div>

            <div className='border-t pt-5'>
              <form.AppField name='category'>
                {(field) => (
                  <field.TextField
                    label='Kategori / bidang'
                    placeholder='Pemrograman, Desain, Perkantoran...'
                    description='Opsional. Membantu pencarian dan pengelompokan modul.'
                    autoComplete='off'
                  />
                )}
              </form.AppField>
            </div>

            <form.AppField name='description'>
              {(field) => (
                <field.TextareaField
                  label='Deskripsi'
                  placeholder='Ringkasan isi, sasaran peserta, dan tujuan modul...'
                  rows={6}
                  description='Opsional. Tuliskan konteks singkat agar staf lain memahami cakupan modul.'
                />
              )}
            </form.AppField>

            <div className='flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between'>
              <p className='text-muted-foreground text-xs leading-relaxed sm:max-w-xs'>
                {isEdit
                  ? 'Versi lama tetap utuh. Untuk mengubah materi, buat merge request revisi.'
                  : 'Versi materi belum dibuat di sini. Setelah modul tersimpan, impor versi awal atau arsip.'}
              </p>
              <div className='flex flex-wrap gap-2'>
                <Button
                  type='button'
                  variant='outline'
                  render={
                    <Link
                      href={
                        isEdit && initialData
                          ? `/dashboard/modules/${initialData.id}`
                          : '/dashboard/modules'
                      }
                    />
                  }
                >
                  Batal
                </Button>
                <form.SubmitButton>{isEdit ? 'Simpan perubahan' : 'Buat modul'}</form.SubmitButton>
              </div>
            </div>
          </form>
        </form.AppForm>
      </CardContent>
    </Card>
  );
}
