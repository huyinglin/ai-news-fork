/**
 * Fetch Status Component for Hacker News
 * SignalRank Dark Theme
 */

'use client';

import { Check, Loader2, X } from 'lucide-react';
import { useState } from 'react';

import { api } from '~/trpc/react';

export function FetchStatus() {
  const [isCancelling, setIsCancelling] = useState(false);
  const utils = api.useUtils();

  const latestJob = api.hackerNews.getLatestJob.useQuery(undefined, {
    refetchInterval: (query) => {
      if (query.state.data?.status === 'IN_PROGRESS') {
        return 2000;
      }
      return false;
    },
  });

  const cancelMutation = api.hackerNews.cancelJob.useMutation({
    onSuccess: () => {
      setIsCancelling(false);
      void utils.hackerNews.getLatestJob.invalidate();
    },
    onError: () => {
      setIsCancelling(false);
    },
  });

  const handleCancel = () => {
    if (isCancelling) return;
    setIsCancelling(true);
    cancelMutation.mutate();
  };

  if (latestJob.isLoading) {
    return null;
  }

  if (!latestJob.data) {
    return (
      <p className="text-sm" style={{ color: '#71717a' }}>
        暂无抓取记录
      </p>
    );
  }

  const job = latestJob.data;
  const isInProgress = job.status === 'IN_PROGRESS';
  const isCompleted = job.status === 'COMPLETED';
  const isFailed = job.status === 'FAILED';

  return (
    <div
      className="inline-flex flex-wrap items-center gap-3 rounded-full px-4 py-2 text-sm"
      style={{
        background: '#111111',
        border: '1px solid #27272a',
      }}
    >
      {isInProgress && (
        <>
          <div className="flex items-center gap-2" style={{ color: '#f97316' }}>
            <Loader2 className="size-4 animate-spin" />
            <span className="font-medium">抓取中...</span>
          </div>
          <button
            onClick={handleCancel}
            disabled={isCancelling}
            className="rounded-md px-3 py-1 text-xs font-medium transition-colors"
            style={{
              background: 'rgba(239, 68, 68, 0.15)',
              color: '#f87171',
              border: '1px solid rgba(239, 68, 68, 0.3)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(239, 68, 68, 0.25)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(239, 68, 68, 0.15)';
            }}
          >
            {isCancelling ? '取消中...' : '终止任务'}
          </button>
        </>
      )}

      {isCompleted && (
        <div className="flex items-center gap-2" style={{ color: '#22c55e' }}>
          <div
            className="flex size-4 items-center justify-center rounded-full"
            style={{ background: '#22c55e' }}
          >
            <Check className="size-3 text-white" strokeWidth={3} />
          </div>
          <span>已抓取 {job.itemCount} 条</span>
        </div>
      )}

      {isFailed && (
        <div className="flex items-center gap-2" style={{ color: '#f87171' }}>
          <div
            className="flex size-4 items-center justify-center rounded-full"
            style={{ background: '#ef4444' }}
          >
            <X className="size-3 text-white" strokeWidth={3} />
          </div>
          <span>抓取失败</span>
        </div>
      )}

      <span style={{ color: '#52525b' }}>·</span>

      <span style={{ color: '#71717a' }}>
        {isInProgress && job.startedAt && (
          <>开始于 {new Date(job.startedAt).toLocaleTimeString('zh-CN')}</>
        )}
        {(isCompleted || isFailed) && job.completedAt && (
          <>完成于 {new Date(job.completedAt).toLocaleTimeString('zh-CN')}</>
        )}
      </span>

      {isFailed && job.errorMessage && (
        <>
          <span style={{ color: '#52525b' }}>·</span>
          <span style={{ color: '#f87171' }} title={job.errorMessage}>
            {job.errorMessage.length > 30
              ? job.errorMessage.slice(0, 30) + '...'
              : job.errorMessage}
          </span>
        </>
      )}
    </div>
  );
}
