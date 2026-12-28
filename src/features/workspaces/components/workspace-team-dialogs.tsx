'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { toast } from 'sonner';
import { useAppForm } from '@/lib/form';
import { apiClient, errorMessage } from '@/lib/api-client';
import { roleLabels, workspaceRoleLabels } from '@/lib/labels';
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

const addMemberSchema = z.object({
  userId: z.string().min(1, 'Pilih pengguna'),
  role: z.enum(['LEAD', 'REVIEWER', 'AUDITOR', 'CONTRIBUTOR', 'VIEWER'])
});

type UserOption = { id: string; name: string; email: string; role: string };

export function AddMemberDialog({
  workspaceId,
  users
}: {
  workspaceId: string;
  users: UserOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues: {
      userId: '',
      role: 'CONTRIBUTOR' as 'LEAD' | 'REVIEWER' | 'AUDITOR' | 'CONTRIBUTOR' | 'VIEWER'
    },
    validators: { onSubmit: addMemberSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        await apiClient(`/workspaces/${workspaceId}/members`, {
          method: 'POST',
          body: JSON.stringify(value)
        });
        toast.success('Anggota workspace disimpan');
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
      <DialogTrigger render={<Button size='sm' variant='outline' />} disabled={users.length === 0}>
        <Icons.userPlus className='size-4' />
        Tambah anggota
      </DialogTrigger>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>Tambah anggota workspace</DialogTitle>
          <DialogDescription>
            Lead dan reviewer harus berrole staff/admin. Anggota yang sudah ada akan diperbarui
            perannya.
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
            <form.AppField name='userId'>
              {(field) => (
                <field.SelectField
                  label='Pengguna'
                  placeholder='Pilih pengguna'
                  required
                  options={users.map((item) => ({
                    value: item.id,
                    label: `${item.name} · ${roleLabels[item.role] ?? item.role} · ${item.email}`
                  }))}
                />
              )}
            </form.AppField>
            <form.AppField name='role'>
              {(field) => (
                <field.SelectField
                  label='Peran di workspace'
                  required
                  options={Object.entries(workspaceRoleLabels).map(([value, label]) => ({
                    value,
                    label
                  }))}
                />
              )}
            </form.AppField>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setOpen(false)}>
                Batal
              </Button>
              <form.SubmitButton>Simpan anggota</form.SubmitButton>
            </DialogFooter>
          </form>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  );
}

export function RemoveMemberButton({
  workspaceId,
  memberId,
  memberName
}: {
  workspaceId: string;
  memberId: string;
  memberName: string;
}) {
  const router = useRouter();
  return (
    <ConfirmButton
      variant='destructive'
      title='Keluarkan anggota?'
      description={`${memberName} akan kehilangan akses ke workspace ini. Tugas aktif harus dipindahkan terlebih dahulu.`}
      confirmLabel='Keluarkan'
      onConfirm={async () => {
        await apiClient(`/workspaces/${workspaceId}/members/${memberId}`, { method: 'DELETE' });
        toast.success('Anggota dikeluarkan');
        router.refresh();
      }}
    >
      <Icons.close className='size-4' />
      Keluarkan
    </ConfirmButton>
  );
}
