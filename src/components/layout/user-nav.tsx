'use client';
/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Icons } from '@/components/icons';
import { UserAvatarProfile } from '@/components/user-avatar-profile';
import { logoutClient } from '@/lib/api-client';
import type { SessionUser } from '@/types/auth';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

export function UserNav({ user }: { user: SessionUser }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleLogout() {
    startTransition(async () => {
      const redirectTo = await logoutClient();
      router.replace(redirectTo);
      router.refresh();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant='ghost' className='h-9 gap-2 px-2' />}>
        <UserAvatarProfile user={user} />
        <span className='hidden text-left text-sm leading-tight sm:grid'>
          <span className='max-w-32 truncate font-medium'>{user.name}</span>
          <span className='text-muted-foreground text-[11px]'>{user.role}</span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent className='w-60' align='end' sideOffset={8}>
        <DropdownMenuGroup>
          <DropdownMenuLabel className='font-normal'>
            <div className='flex flex-col space-y-1'>
              <p className='text-sm leading-none font-medium'>{user.name}</p>
              <p className='text-muted-foreground text-xs leading-none'>{user.email}</p>
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem render={<Link href='/dashboard/settings' />}>
            <Icons.settings className='mr-2 size-4' />
            Profil & Keamanan
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleLogout} disabled={isPending}>
          <Icons.logout className='mr-2 size-4' />
          {isPending ? 'Keluar...' : 'Keluar'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
