'use client';

import Link from 'next/link';
import { Icons } from '@/components/icons';
import { StatusPage } from '@/components/status-page';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const dashboardLink = (
  <Link href='/dashboard' className={cn(buttonVariants({ variant: 'outline' }))}>
    Kembali ke ringkasan
  </Link>
);

export function NotFoundState({
  title = 'Halaman tidak ditemukan',
  description = 'Halaman yang Anda cari tidak ada atau sudah dipindahkan. Periksa alamat atau kembali ke ringkasan.',
  className
}: {
  title?: string;
  description?: string;
  className?: string;
}) {
  return (
    <StatusPage
      className={className}
      code='404'
      title={title}
      description={description}
      actions={dashboardLink}
    />
  );
}

export function ErrorState({
  digest,
  onRetry,
  retrying = false,
  className
}: {
  digest?: string;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}) {
  return (
    <StatusPage
      className={className}
      code='500'
      title='Terjadi kesalahan'
      description='Halaman tidak dapat dimuat karena kesalahan tak terduga. Coba lagi; bila terus berulang, hubungi admin.'
      actions={
        <>
          {onRetry && (
            <Button onClick={onRetry} disabled={retrying}>
              {retrying && <Icons.spinner className='animate-spin' />}
              {retrying ? 'Mencoba lagi...' : 'Coba lagi'}
            </Button>
          )}
          {dashboardLink}
        </>
      }
      footer={
        digest && (
          <p className='text-muted-foreground text-xs'>
            ID error: <span className='font-mono'>{digest}</span>
          </p>
        )
      }
    />
  );
}

export function ForbiddenState({ className }: { className?: string }) {
  return (
    <StatusPage
      className={className}
      code='403'
      title='Akses dibatasi'
      description='Anda tidak memiliki izin untuk membuka halaman ini. Hubungi lead workspace atau admin LepKom.'
      actions={dashboardLink}
    />
  );
}

export function MaintenanceState({ className }: { className?: string }) {
  return (
    <StatusPage
      className={className}
      icon={<Icons.settings />}
      title='Sedang dalam pemeliharaan'
      description='Sistem sedang ditingkatkan agar lebih cepat dan aman. Data yang sudah tersimpan tidak terpengaruh.'
      actions={dashboardLink}
    />
  );
}
