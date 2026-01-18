/**
 * Notifications Page
 * Modern dark theme with elegant card design
 * Design: Dark Mode OLED + Emerald accent
 */

import { Bell, Sparkles } from 'lucide-react';
import { redirect } from 'next/navigation';

import { NotificationList } from '~/components/notification';
import { auth } from '~/server/auth';

export default async function NotificationsPage() {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  return (
    <div
      className="min-h-[calc(100vh-4rem)]"
      style={{
        background: '#0a0a0a',
        marginLeft: '-1rem',
        marginRight: '-1rem',
        marginTop: '-1.5rem',
        marginBottom: '-1.5rem',
        paddingLeft: '1rem',
        paddingRight: '1rem',
        paddingTop: '3rem',
        paddingBottom: '3rem',
      }}
    >
      {/* Ambient glow effect */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 40% at 50% 0%, rgba(16, 185, 129, 0.08), transparent)',
          zIndex: 0,
        }}
      />

      <div className="relative z-10 mx-auto max-w-3xl">
        {/* Header Section */}
        <div className="mb-8">
          <div className="flex items-center gap-4">
            <div
              className="flex size-14 items-center justify-center rounded-2xl"
              style={{
                background:
                  'linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(6, 95, 70, 0.2) 100%)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
              }}
            >
              <Bell className="size-7 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-white">通知中心</h1>
              <p className="mt-1 text-zinc-400">及时获取仓库报告和系统更新</p>
            </div>
          </div>

          {/* Stats Bar */}
          <div className="mt-6 flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-emerald-400" />
              <span className="text-sm text-zinc-400">智能推送通知</span>
            </div>
            <div className="h-4 w-px bg-zinc-800" />
            <span className="text-sm text-zinc-500">订阅的仓库将自动推送更新</span>
          </div>
        </div>

        {/* Notification List */}
        <NotificationList />
      </div>
    </div>
  );
}
