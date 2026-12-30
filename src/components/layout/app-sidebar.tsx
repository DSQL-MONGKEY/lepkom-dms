'use client';
/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar
} from '@/components/ui/sidebar';
import { Icons } from '@/components/icons';
import { UserAvatarProfile } from '@/components/user-avatar-profile';
import { navGroups } from '@/config/nav-config';
import { useFilteredNavGroups } from '@/hooks/use-nav';
import { logoutClient } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import type { SessionUser } from '@/types/auth';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTransition } from 'react';

const itemClass =
  'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground data-active:bg-sidebar-accent data-active:font-medium data-active:text-sidebar-accent-foreground';

function isActivePath(pathname: string, url: string) {
  if (url === '/dashboard') return pathname === '/dashboard';
  return pathname === url || pathname.startsWith(`${url}/`);
}

export default function AppSidebar({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const groups = useFilteredNavGroups(navGroups, user.role);
  const { isMobile, setOpenMobile } = useSidebar();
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
    <Sidebar collapsible='icon' variant='inset'>
      <SidebarHeader>
        <SidebarMenuButton
          size='lg'
          render={<Link href='/dashboard' aria-label='LepKom DMS' />}
          tooltip='LepKom DMS'
          className='gap-3'
        >
          <div className='bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-lg'>
            <Icons.library className='size-4' />
          </div>
          <div className='grid min-w-0 flex-1 text-left text-sm leading-tight'>
            <span className='truncate font-semibold'>LepKom DMS</span>
            <span className='text-muted-foreground truncate text-xs'>Dokumen & Revisi</span>
          </div>
        </SidebarMenuButton>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarMenu className='gap-1'>
              {group.items.map((item) => {
                const Icon = item.icon ? Icons[item.icon] : Icons.page;
                const active = isActivePath(pathname, item.url);
                return (
                  <SidebarMenuItem key={item.url}>
                    <SidebarMenuButton
                      render={<Link href={item.url} aria-label={item.title} />}
                      tooltip={item.title}
                      isActive={active}
                      className={cn(itemClass)}
                      onClick={() => {
                        if (isMobile) setOpenMobile(false);
                      }}
                    >
                      <Icon />
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
                    size='lg'
                    className='gap-3 data-popup-open:bg-sidebar-accent'
                  />
                }
              >
                <UserAvatarProfile user={user} />
                <div className='grid min-w-0 flex-1 text-left text-sm leading-tight'>
                  <span className='truncate font-medium'>{user.name}</span>
                  <span className='text-muted-foreground truncate text-xs'>{user.role}</span>
                </div>
                <Icons.chevronsUpDown className='ml-auto size-4' />
              </DropdownMenuTrigger>
              <DropdownMenuContent side='top' align='start' className='w-56' sideOffset={8}>
                <DropdownMenuGroup>
                  <DropdownMenuLabel className='font-normal'>
                    <div className='flex flex-col space-y-1'>
                      <span className='text-sm font-medium'>{user.name}</span>
                      <span className='text-muted-foreground text-xs'>{user.email}</span>
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem render={<Link href='/dashboard/settings' />}>
                  <Icons.settings className='mr-2 size-4' />
                  Profil & Keamanan
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleLogout} disabled={isPending}>
                  <Icons.logout className='mr-2 size-4' />
                  {isPending ? 'Keluar...' : 'Keluar'}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
