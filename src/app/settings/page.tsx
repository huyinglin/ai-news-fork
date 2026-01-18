/**
 * Settings Page
 * Minimalist design with shadcn/ui
 */

import { Settings } from 'lucide-react';
import { redirect } from 'next/navigation';
import { HNSettingsForm } from '~/components/hacker-news';
import { auth } from '~/server/auth';
import { SettingsForm } from './SettingsForm';

export default async function SettingsPage() {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg bg-gradient-primary shadow-md shadow-primary/20">
          <Settings className="size-5 text-primary-foreground" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gradient">设置</h1>
          <p className="text-sm text-muted-foreground">管理账户和通知偏好设置</p>
        </div>
      </div>

      <div className="space-y-6">
        <SettingsForm userEmail={session.user?.email ?? ''} userName={session.user?.name ?? ''} />
        <HNSettingsForm />
      </div>
    </div>
  );
}
