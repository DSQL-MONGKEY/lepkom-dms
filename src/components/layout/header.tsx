import { Separator } from '../ui/separator';
import { SidebarToggle } from './sidebar-toggle';
import { ThemeModeToggle } from '@/components/themes/theme-mode-toggle';
import { ThemeSelector } from '@/components/themes/theme-selector';
import { UserNav } from './user-nav';
import type { SessionUser } from '@/types/auth';

export default function Header({ user }: { user: SessionUser }) {
  return (
    <header className='flex h-14 shrink-0 items-center gap-3 border-b px-3 md:px-4'>
      <div className='flex min-w-0 flex-1 items-center gap-2'>
        <SidebarToggle />
        <Separator orientation='vertical' className='mx-1 h-4 data-vertical:self-center' />
        <div className='min-w-0'>
          <p className='truncate text-sm font-semibold'>LepKom DMS</p>
          <p className='text-muted-foreground hidden truncate text-xs sm:block'>
            Pengelolaan modul kursus dan riwayat revisi
          </p>
        </div>
      </div>

      <div className='flex shrink-0 items-center gap-1'>
        <div className='hidden sm:block'>
          <ThemeSelector />
        </div>
        <ThemeModeToggle />
        <UserNav user={user} />
      </div>
    </header>
  );
}
