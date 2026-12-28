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
import { ConfirmButton } from '@/components/confirm-button';

const editItemSchema = z.object({
  title: z.string().trim().min(2, 'Judul minimal 2 karakter').max(180),
  description: z.string().max(4000),
  kind: z.enum(['CONTENT', 'REVIEW', 'AUDIT', 'FINAL', 'OTHER']),
  assigneeId: z.string(),
  required: z.boolean(),
  dueDate: z.string()
});

type MemberOption = { id: string; name: string; role: string };

function dateInputValue(date: Date | null) {
  if (!date) return '';
  return date.toISOString().slice(0, 10);
}

export function EditWorkItemDialog({
  workspaceId,
  item,
  members
}: {
  workspaceId: string;
  item: {
    id: string;
    title: string;
    description: string | null;
    kind: 'CONTENT' | 'REVIEW' | 'AUDIT' | 'FINAL' | 'OTHER';
    assigneeId: string | null;
    required: boolean;
    dueDate: Date | null;
  };
  members: MemberOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues: {
      title: item.title,
      description: item.description ?? '',
      kind: item.kind,
      assigneeId: item.assigneeId ?? '__none__',
      required: item.required,
      dueDate: dateInputValue(item.dueDate)
    },
    validators: { onSubmit: editItemSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        await apiClient(`/workspaces/${workspaceId}/items/${item.id}`, {
          method: 'PATCH',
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
        toast.success('Item pekerjaan diperbarui');
        setOpen(false);
        router.refresh();
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size='sm' variant='outline' />}>
        <Icons.edit className='size-4' />
        Ubah item
      </DialogTrigger>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>Ubah item pekerjaan</DialogTitle>
          <DialogDescription>
            Perbarui scope, assignee, tenggat, atau status wajib item.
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
              {(field) => <field.TextField label='Judul item' required />}
            </form.AppField>
            <form.AppField name='description'>
              {(field) => <field.TextareaField label='Deskripsi / scope' rows={3} />}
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
                  description='Harus disetujui sebelum rilis final.'
                />
              )}
            </form.AppField>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setOpen(false)}>
                Batal
              </Button>
              <form.SubmitButton>Simpan perubahan</form.SubmitButton>
            </DialogFooter>
          </form>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  );
}

export function WorkItemReopenButton({
  workspaceId,
  itemId
}: {
  workspaceId: string;
  itemId: string;
}) {
  const router = useRouter();
  return (
    <ConfirmButton
      title='Buka kembali item yang sudah disetujui?'
      description='Status item kembali dikerjakan. Approval sebelumnya ditandai digantikan, dan kandidat rilis yang belum diterbitkan dibatalkan. Riwayat tetap tersimpan.'
      confirmLabel='Buka kembali'
      onConfirm={async () => {
        await apiClient(`/workspaces/${workspaceId}/items/${itemId}`, {
          method: 'PATCH',
          body: JSON.stringify({ action: 'REOPEN' })
        });
        toast.success('Item dibuka kembali');
        router.refresh();
      }}
    >
      <Icons.refresh className='size-4' />
      Buka kembali
    </ConfirmButton>
  );
}

export function CancelWorkItemButton({
  workspaceId,
  itemId
}: {
  workspaceId: string;
  itemId: string;
}) {
  const router = useRouter();
  return (
    <ConfirmButton
      variant='destructive'
      title='Batalkan item ini?'
      description='Item tidak lagi dihitung sebagai pekerjaan wajib. Item yang sudah disetujui tidak dapat dibatalkan.'
      confirmLabel='Batalkan item'
      onConfirm={async () => {
        await apiClient(`/workspaces/${workspaceId}/items/${itemId}`, {
          method: 'PATCH',
          body: JSON.stringify({ action: 'CANCEL' })
        });
        toast.success('Item dibatalkan');
        router.refresh();
      }}
    >
      <Icons.close className='size-4' />
      Batalkan
    </ConfirmButton>
  );
}
