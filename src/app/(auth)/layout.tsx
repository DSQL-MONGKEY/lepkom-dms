import { Icons } from '@/components/icons';
import Link from 'next/link';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className='bg-muted/30 flex min-h-svh flex-col items-center justify-center gap-6 p-4'>
      <Link href='/' className='flex items-center gap-3'>
        <div className='bg-primary text-primary-foreground flex size-10 items-center justify-center rounded-xl'>
          <Icons.library className='size-5' />
        </div>
        <div>
          <p className='text-lg font-semibold'>LepKom DMS</p>
          <p className='text-muted-foreground text-xs'>Document Management System</p>
        </div>
      </Link>
      <div className='w-full max-w-md'>{children}</div>
      <p className='text-muted-foreground text-center text-xs'>
        Lembaga Pengembangan dan Komputerisasi · Akses internal
      </p>
    </div>
  );
}
