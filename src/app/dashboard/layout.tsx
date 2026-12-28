import AppSidebar from '@/components/layout/app-sidebar';
import Header from '@/components/layout/header';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { requirePageUser } from '@/server/auth/session';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();

  return (
    <SidebarProvider defaultOpen>
      <AppSidebar user={user} />
      <SidebarInset>
        <Header user={user} />
        <div className='flex min-h-0 flex-1 flex-col overflow-y-auto'>{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
