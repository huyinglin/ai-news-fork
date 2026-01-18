/**
 * Welcome Component
 * Minimalist design
 */

'use client';

import { Button } from 'antd';
import Link from 'next/link';

interface WelcomeProps {
  isLoggedIn: boolean;
  userName?: string | null;
}

export function Welcome({ isLoggedIn, userName }: WelcomeProps) {
  if (isLoggedIn) {
    return (
      <div className="flex flex-col items-center gap-6">
        <p className="text-lg text-muted-foreground">
          欢迎回来，<span className="font-medium text-foreground">{userName || '用户'}</span>
        </p>
        <Link href="/dashboard">
          <Button type="primary" size="large">
            进入仪表板
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-6">
      <p className="text-lg text-muted-foreground">追踪 GitHub 仓库并获取 AI 驱动的更新</p>
      <div className="flex gap-4">
        <Link href="/login">
          <Button type="default" size="large">
            登录
          </Button>
        </Link>
        <Link href="/register">
          <Button type="primary" size="large">
            开始使用
          </Button>
        </Link>
      </div>
    </div>
  );
}

// Keep LatestPost as empty export for backwards compatibility
export function LatestPost() {
  return null;
}
