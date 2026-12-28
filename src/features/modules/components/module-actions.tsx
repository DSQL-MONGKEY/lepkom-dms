'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api-client';
import { ConfirmButton } from '@/components/confirm-button';
import { Icons } from '@/components/icons';

export function ArchiveModuleButton({
  moduleId,
  archived
}: {
  moduleId: string;
  archived: boolean;
}) {
  const router = useRouter();
  return (
    <ConfirmButton
      variant='outline'
      title={archived ? 'Aktifkan kembali modul?' : 'Arsipkan modul?'}
      description={
        archived
          ? 'Modul akan kembali muncul di daftar aktif dan dapat digunakan untuk revisi baru.'
          : 'Modul diarsipkan dari daftar aktif. Riwayat versi tetap tersimpan dan link publik tidak dapat diakses.'
      }
      confirmLabel={archived ? 'Aktifkan kembali' : 'Arsipkan'}
      onConfirm={async () => {
        await apiClient(`/modules/${moduleId}`, {
          method: 'PATCH',
          body: JSON.stringify({ archived: !archived })
        });
        toast.success(archived ? 'Modul diaktifkan kembali' : 'Modul diarsipkan');
        router.refresh();
      }}
    >
      <Icons.archive className='size-4' />
      {archived ? 'Aktifkan kembali' : 'Arsipkan'}
    </ConfirmButton>
  );
}

export function ActivateVersionButton({
  moduleId,
  versionId
}: {
  moduleId: string;
  versionId: string;
}) {
  const router = useRouter();
  return (
    <ConfirmButton
      size='sm'
      title='Jadikan versi ini aktif?'
      description='Versi aktif sebelumnya tetap tersimpan di riwayat, tetapi tidak lagi ditandai sedang digunakan. Aksi ini tercatat di jejak audit.'
      confirmLabel='Jadikan aktif'
      onConfirm={async () => {
        await apiClient(`/modules/${moduleId}/versions/${versionId}/activate`, { method: 'POST' });
        toast.success('Versi aktif diperbarui');
        router.refresh();
      }}
    >
      <Icons.circleCheck className='size-4' />
      Jadikan aktif
    </ConfirmButton>
  );
}

export function RevokeShareButton({ shareId }: { shareId: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      variant='destructive'
      title='Cabut link publik?'
      description='Siapa pun yang membuka link ini akan langsung melihat pesan bahwa link tidak berlaku. Tindakan tidak dapat dibatalkan.'
      confirmLabel='Cabut link'
      onConfirm={async () => {
        await apiClient(`/shares/${shareId}`, { method: 'DELETE' });
        toast.success('Link publik dicabut');
        router.refresh();
      }}
    >
      <Icons.close className='size-4' />
      Cabut
    </ConfirmButton>
  );
}
