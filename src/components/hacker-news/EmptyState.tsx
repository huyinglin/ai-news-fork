/**
 * Empty State Component for Hacker News
 * SignalRank Dark Theme
 */

'use client';

import { Loader2, Newspaper, RefreshCw } from 'lucide-react';

import { api } from '~/trpc/react';

export function EmptyState() {
  const utils = api.useUtils();
  const latestJob = api.hackerNews.getLatestJob.useQuery();

  const isJobRunning = latestJob.data?.status === 'IN_PROGRESS';

  const handleRefresh = () => {
    void utils.hackerNews.list.invalidate();
    void utils.hackerNews.stats.invalidate();
  };

  return (
    <div
      className="flex flex-col items-center justify-center rounded-xl py-16 text-center"
      style={{
        background: '#111111',
        border: '1px solid #27272a',
      }}
    >
      <div
        className="mb-6 flex size-16 items-center justify-center rounded-full"
        style={{ background: '#1a1a1a' }}
      >
        <Newspaper className="size-8" style={{ color: '#52525b' }} />
      </div>

      <h3 className="mb-2 text-lg font-medium" style={{ color: '#fafafa' }}>
        暂无热点新闻
      </h3>

      <p className="mb-6 max-w-sm text-sm" style={{ color: '#71717a' }}>
        {isJobRunning
          ? '正在抓取最新热点新闻，请稍候...'
          : '点击「立即获取」抓取最新的 Hacker News 热点新闻'}
      </p>

      {isJobRunning ? (
        <div className="flex items-center gap-2" style={{ color: '#f97316' }}>
          <Loader2 className="size-4 animate-spin" />
          <span className="text-sm">抓取中...</span>
        </div>
      ) : (
        <button
          onClick={handleRefresh}
          className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          style={{
            background: 'transparent',
            color: '#a1a1aa',
            border: '1px solid #27272a',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#1a1a1a';
            e.currentTarget.style.color = '#fafafa';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = '#a1a1aa';
          }}
        >
          <RefreshCw className="size-4" />
          刷新列表
        </button>
      )}

      {latestJob.data && latestJob.data.status !== 'IN_PROGRESS' && (
        <p className="mt-6 text-xs" style={{ color: '#52525b' }}>
          上次抓取:{' '}
          {latestJob.data.completedAt
            ? new Date(latestJob.data.completedAt).toLocaleString('zh-CN')
            : '未知'}
          {latestJob.data.status === 'FAILED' && (
            <span className="ml-2" style={{ color: '#f87171' }}>
              (失败: {latestJob.data.errorMessage})
            </span>
          )}
        </p>
      )}
    </div>
  );
}
