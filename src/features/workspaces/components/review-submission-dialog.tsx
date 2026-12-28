'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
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
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Icons } from '@/components/icons';

export function ReviewSubmissionDialog({
  submissionId,
  itemTitle,
  versionNo
}: {
  submissionId: string;
  itemTitle: string;
  versionNo: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<'APPROVED' | 'CHANGES_REQUESTED' | null>(null);

  async function submit(decision: 'APPROVED' | 'CHANGES_REQUESTED') {
    setError(null);
    if (decision === 'CHANGES_REQUESTED' && !note.trim()) {
      setError('Catatan wajib diisi saat meminta revisi.');
      return;
    }
    setPending(decision);
    try {
      await apiClient(`/submissions/${submissionId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, note: note.trim() || null })
      });
      toast.success(decision === 'APPROVED' ? 'Submission disetujui' : 'Permintaan revisi dikirim');
      setOpen(false);
      setNote('');
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(null);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          setError(null);
          setNote('');
        }
      }}
    >
      <DialogTrigger render={<Button size='sm' variant='secondary' />}>
        <Icons.shield className='size-4' />
        Review
      </DialogTrigger>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>Review submission</DialogTitle>
          <DialogDescription>
            {itemTitle} · submission versi {versionNo}. Setujui bila sudah sesuai, atau minta revisi
            dengan catatan.
          </DialogDescription>
        </DialogHeader>
        <div className='space-y-3'>
          {error && (
            <div
              role='alert'
              className='bg-destructive/10 text-destructive rounded-lg px-3 py-2 text-sm'
            >
              {error}
            </div>
          )}
          <div className='space-y-2'>
            <Label htmlFor={`review-note-${submissionId}`}>
              Catatan review (opsional untuk approval)
            </Label>
            <Textarea
              id={`review-note-${submissionId}`}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={4}
              placeholder='Tuliskan masukan, bagian yang perlu diperbaiki, atau ringkasan pengecekan...'
            />
          </div>
          <p className='text-muted-foreground text-xs'>
            Anda tidak dapat mereview submission yang Anda unggah sendiri. Keputusan tercatat
            permanen di riwayat.
          </p>
        </div>
        <DialogFooter>
          <Button
            type='button'
            variant='outline'
            onClick={() => setOpen(false)}
            disabled={Boolean(pending)}
          >
            Batal
          </Button>
          <Button
            type='button'
            variant='outline'
            onClick={() => submit('CHANGES_REQUESTED')}
            disabled={Boolean(pending)}
          >
            {pending === 'CHANGES_REQUESTED' ? 'Mengirim...' : 'Minta revisi'}
          </Button>
          <Button type='button' onClick={() => submit('APPROVED')} disabled={Boolean(pending)}>
            {pending === 'APPROVED' ? 'Menyimpan...' : 'Setujui'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
