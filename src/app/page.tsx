import { getServerUser } from '@/server/auth/session';
import { redirect } from 'next/navigation';

export default async function HomePage() {
  const user = await getServerUser();
  redirect(user ? '/dashboard' : '/login');
}
