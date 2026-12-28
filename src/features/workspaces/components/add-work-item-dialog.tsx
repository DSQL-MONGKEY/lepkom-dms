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

const itemFormSchema = z.object({
  title: z.string().trim().min(2, 'Judul minimal 2 karakter').max(180),
  description: z.string().max(4000),
  kind: z.enum(['CONTENT', 'REVIEW', 'AUDIT', 'FINAL', 'OTHER']),
  assigneeId: z.string(),
  required: z.boolean(),
  dueDate: z.string()
});

type MemberOption = { id: string; name: string; role: string };

export function AddWorkItemDialog({
  workspaceId,
  members
}: {
  workspaceId: string;
  members: MemberOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues: {
      title: '',
      description: '',
      kind: 'CONTENT' as 'CONTENT' | 'REVIEW' | 'AUDIT' | 'FINAL' | 'OTHER',
      assigneeId: '__none__',
      required: true,
      dueDate: ''
    },
    validators: { onSubmit: itemFormSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        await apiClient(`/workspaces/${workspaceId}/items`, {
          method: 'POST',
          body: JSON.stringify({
            title: value.title,
            description: value.description.trim() || null,
            kind: value.kind,
            assigneeId: value.assigneeId === '__none__' ? null : value.assigneeId,
            required: value.required,
            dueDate: value.dueDate
              ? new Date(`${value.dueDate}T23:59:59+07:00`).toISOString()
              : null
          })
        });
        toast.success('Item pekerjaan ditambahkan');
        setOpen(false);
        form.reset();
        router.refresh();
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size='sm' />}>
        <Icons.add className='size-4' />
        Tambah item
      </DialogTrigger>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>Tambah item pekerjaan</DialogTitle>
          <DialogDescription>
            Pecah revisi menjadi bagian yang dapat di-assign, diunggah, dan disetujui secara
            terpisah.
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
              {(field) => (
                <field.TextField label='Judul item' placeholder='Bab 1 · Pendahuluan' required />
              )}
            </form.AppField>
            <form.AppField name='description'>
              {(field) => (
                <field.TextareaField
                  label='Deskripsi / scope'
                  placeholder='Apa yang harus dikerjakan dan kriteria selesainya...'
                  rows={3}
                />
              )}
            </form.AppField>
            <div className='grid gap-4 sm:grid-cols-2'>
              <form.AppField name='kind'>
                {(field) => (
                  <field.SelectField
                    label='Jenis item'
                    options={[
                      { value: 'CONTENT', label: 'Konten / Bab' },
                      { value: 'REVIEW', label: 'Review' },
                      { value: 'AUDIT', label: 'Audit' },
                      { value: 'FINAL', label: 'Finalisasi' },
                      { value: 'OTHER', label: 'Lainnya' }
                    ]}
                  />
                )}
              </form.AppField>
              <form.AppField name='assigneeId'>
                {(field) => (
                  <field.SelectField
                    label='Assignee'
                    options={[
                      { value: '__none__', label: 'Belum ditugaskan' },
                      ...members.map((member) => ({ value: member.id, label: member.name }))
                    ]}
                  />
                )}
              </form.AppField>
            </div>
            <form.AppField name='dueDate'>
              {(field) => <field.TextField label='Tenggat (opsional)' type='date' />}
            </form.AppField>
            <form.AppField name='required'>
              {(field) => (
                <field.SwitchField
                  label='Item wajib'
                  description='Semua item wajib harus disetujui sebelum file final dapat diunggah dan diterbitkan.'
                />
              )}
            </form.AppField>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setOpen(false)}>
                Batal
              </Button>
              <form.SubmitButton>Tambah item</form.SubmitButton>
            </DialogFooter>
          </form>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  );
}
