/**
 * Notifications Layout
 * Wraps notifications page with MainLayout navigation
 */

import { redirect } from 'next/navigation';
import { MainLayout } from '~/components/layout/MainLayout';
import { auth } from '~/server/auth';

export default async function NotificationsLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  if (!session?.user) {
    redirect('/login');
  }

  return <MainLayout>{children}</MainLayout>;
}
