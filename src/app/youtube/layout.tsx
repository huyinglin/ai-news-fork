/**
 * YouTube Layout
 * Feature: 009-youtube-analysis
 */

import { redirect } from 'next/navigation';
import { MainLayout } from '~/components/layout/MainLayout';
import { YouTubeNav } from '~/components/youtube';
import { auth } from '~/server/auth';

export default async function YouTubeLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  if (!session?.user) {
    redirect('/login');
  }

  return (
    <MainLayout>
      <div className="flex flex-col">
        <YouTubeNav />
        <div className="flex-1">{children}</div>
      </div>
    </MainLayout>
  );
}
