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

const submissionSchema = z.object({
  note: z.string().max(2000)
});

export function UploadSubmissionDialog({
  workspaceId,
  itemId,
  nextVersionNo
}: {
  workspaceId: string;
  itemId: string;
  nextVersionNo: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues: { note: '' },
    validators: { onSubmit: submissionSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      if (!file) {
        setError('Pilih file yang akan diunggah.');
        return;
      }
      try {
        const fileId = await uploadFile(file, 'SUBMISSION');
        await apiClient(`/workspaces/${workspaceId}/items/${itemId}/submissions`, {
          method: 'POST',
          body: JSON.stringify({ fileId, note: value.note.trim() || null })
        });
        toast.success('Submission terunggah dan menunggu review');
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
        Unggah submission
      </DialogTrigger>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>Unggah submission versi {nextVersionNo}</DialogTitle>
          <DialogDescription>
            File yang diunggah tidak menimpa submission sebelumnya. Setelah diunggah, submission
            menunggu review staff.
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
              <Label htmlFor='submission-file'>File submission</Label>
              <Input
                id='submission-file'
                type='file'
                accept='.docx,.pdf'
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
              <p className='text-muted-foreground text-xs'>Format .docx atau .pdf.</p>
            </div>
            <form.AppField name='note'>
              {(field) => (
                <field.TextareaField
                  label='Catatan untuk reviewer (opsional)'
                  placeholder='Ringkasan perubahan yang dilakukan pada versi ini...'
                  rows={4}
                />
              )}
            </form.AppField>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setOpen(false)}>
                Batal
              </Button>
              <form.SubmitButton>Unggah dan ajukan review</form.SubmitButton>
            </DialogFooter>
          </form>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  );
}
