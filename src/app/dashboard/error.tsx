'use client';

import { Button } from '@/components/ui/button';
import { StatusPage } from '@/components/status-page';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function DashboardError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className='flex flex-1 items-center justify-center p-6'>
      <StatusPage
        code='500'
        title='Gagal memuat halaman'
        description='Terjadi kesalahan saat memuat data. Coba muat ulang halaman atau kembali ke ringkasan.'
        actions={
          <Button
            onClick={() => {
              router.refresh();
              reset();
            }}
          >
            Coba lagi
          </Button>
        }
        footer={
          error.digest && <p className='text-muted-foreground text-xs'>ID error: {error.digest}</p>
        }
      />
    </div>
  );
}
