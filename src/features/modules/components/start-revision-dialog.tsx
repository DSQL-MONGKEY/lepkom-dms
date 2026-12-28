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
import { Icons } from '@/components/icons';

const CURRENT_YEAR = new Date().getFullYear();

const workspaceFormSchema = z.object({
  title: z.string().trim().min(3, 'Judul minimal 3 karakter').max(180),
  scope: z.string().trim().min(5, 'Scope minimal 5 karakter').max(4000),
  targetYear: z.number().int().min(2000).max(2100),
  dueDate: z.string()
});

export function StartRevisionDialog({
  moduleId,
  activeVersionNo,
  activeYear
}: {
  moduleId: string;
  activeVersionNo: number;
  activeYear: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextYear = Math.max(CURRENT_YEAR, activeYear);

  const form = useAppForm({
    defaultValues: {
      title: `Revisi ${nextYear}`,
      scope: '',
      targetYear: nextYear,
      dueDate: ''
    },
    validators: { onSubmit: workspaceFormSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        const result = await apiClient<{ workspace: { id: string } }>(
          `/modules/${moduleId}/workspaces`,
          {
            method: 'POST',
            body: JSON.stringify({
              title: value.title,
              scope: value.scope,
              targetYear: value.targetYear,
              dueDate: value.dueDate
                ? new Date(`${value.dueDate}T23:59:59+07:00`).toISOString()
                : null
            })
          }
        );
        toast.success('Workspace revisi dibuat');
        setOpen(false);
        router.push(`/dashboard/workspaces/${result.workspace.id}`);
        router.refresh();
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Icons.add className='size-4' />
        Mulai revisi
      </DialogTrigger>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>Mulai revisi modul</DialogTitle>
          <DialogDescription>
            Workspace baru akan berbasis versi aktif {activeVersionNo} ({activeYear}). Hanya boleh
            ada satu workspace terbuka per modul.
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
            <form.AppField name='title'>
              {(field) => <field.TextField label='Nama workspace' required />}
            </form.AppField>
            <form.AppField name='scope'>
              {(field) => (
                <field.TextareaField
                  label='Scope / tujuan revisi'
                  placeholder='Jelaskan bagian modul yang akan diubah dan target hasilnya...'
                  rows={4}
                  required
                />
              )}
            </form.AppField>
            <div className='grid gap-4 sm:grid-cols-2'>
              <form.AppField name='targetYear'>
                {(field) => (
                  <field.TextField
                    label='Target tahun edisi'
                    type='number'
                    min={2000}
                    max={2100}
                    required
                  />
                )}
              </form.AppField>
              <form.AppField name='dueDate'>
                {(field) => <field.TextField label='Tenggat (opsional)' type='date' />}
              </form.AppField>
            </div>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setOpen(false)}>
                Batal
              </Button>
              <form.SubmitButton>Buat workspace</form.SubmitButton>
            </DialogFooter>
          </form>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  );
}
