/**
 * Activity Page
 * Minimalist design with shadcn/ui
 */

import { Activity } from 'lucide-react';
import { redirect } from 'next/navigation';

import { ActivityDashboard } from '~/components/activity';
import { auth } from '~/server/auth';

export const metadata = {
  title: 'Activity | GitHub Sentinel',
  description: 'Track and analyze GitHub activity across your subscriptions',
};

export default async function ActivityPage() {
  const session = await auth();

  if (!session?.user) {
    redirect('/login');
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10">
          <Activity className="size-5 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">活动动态</h1>
          <p className="text-sm text-muted-foreground">追踪和分析订阅仓库的 GitHub 活动</p>
        </div>
      </div>

      <ActivityDashboard />
    </div>
  );
}
