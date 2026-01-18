/**
 * Empty State Component for Twitter
 * SignalRank Dark Theme
 */

'use client';

import { Twitter } from 'lucide-react';

export function EmptyState() {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-xl py-16"
      style={{
        background: '#111111',
        border: '1px solid #1a1a1a',
      }}
    >
      <div
        className="mb-4 flex size-16 items-center justify-center rounded-full"
        style={{
          background: 'rgba(29, 161, 242, 0.1)',
        }}
      >
        <Twitter className="size-8" style={{ color: '#1DA1F2' }} />
      </div>
      <h3 className="mb-2 text-lg font-semibold" style={{ color: '#fafafa' }}>
        暂无推文
      </h3>
      <p className="max-w-sm text-center text-sm" style={{ color: '#71717a' }}>
        请先配置目标 Twitter 用户名，然后点击&quot;立即抓取&quot;获取关注列表的最新推文
      </p>
    </div>
  );
}
