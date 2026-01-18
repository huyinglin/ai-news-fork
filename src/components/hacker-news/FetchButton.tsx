/**
 * Fetch Button Component for Hacker News
 * SignalRank Dark Theme
 */

'use client';

import { Loader2, RefreshCw } from 'lucide-react';

import { api } from '~/trpc/react';

interface FetchButtonProps {
  onJobStarted?: (jobId: string) => void;
  disabled?: boolean;
}

export function FetchButton({ onJobStarted, disabled }: FetchButtonProps) {
  const utils = api.useUtils();
  const latestJob = api.hackerNews.getLatestJob.useQuery();
  const triggerFetch = api.hackerNews.triggerFetch.useMutation({
    onSuccess: (result) => {
      void utils.hackerNews.getLatestJob.invalidate();
      void utils.hackerNews.list.invalidate();
      void utils.hackerNews.stats.invalidate();

      if (result.success && result.jobId) {
        onJobStarted?.(result.jobId);
      } else if (result.alreadyRunning && result.jobId) {
        onJobStarted?.(result.jobId);
      }
    },
  });

  const isJobRunning = latestJob.data?.status === 'IN_PROGRESS';
  const isLoading = triggerFetch.isPending || latestJob.isLoading;
  const isDisabled = disabled || isJobRunning || isLoading;

  const handleClick = () => {
    if (!isDisabled) {
      triggerFetch.mutate();
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={isDisabled}
      data-testid="start-fetch-btn"
      className="relative flex items-center gap-2 overflow-hidden rounded-xl px-5 py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50"
      style={{
        background: isDisabled ? '#27272a' : 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
        color: isDisabled ? '#71717a' : '#0a0a0a',
        boxShadow: isDisabled ? 'none' : '0 0 20px rgba(249, 115, 22, 0.3)',
      }}
      onMouseEnter={(e) => {
        if (!isDisabled) {
          e.currentTarget.style.boxShadow = '0 0 30px rgba(249, 115, 22, 0.5)';
          e.currentTarget.style.transform = 'translateY(-1px)';
        }
      }}
      onMouseLeave={(e) => {
        if (!isDisabled) {
          e.currentTarget.style.boxShadow = '0 0 20px rgba(249, 115, 22, 0.3)';
          e.currentTarget.style.transform = 'translateY(0)';
        }
      }}
    >
      {/* Shine effect */}
      {!isDisabled && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent)',
            transform: 'translateX(-100%)',
            animation: 'shine 3s infinite',
          }}
        />
      )}
      {isLoading ? (
        <>
          <Loader2 className="size-4 animate-spin" />
          处理中...
        </>
      ) : isJobRunning || disabled ? (
        <>
          <Loader2 className="size-4 animate-spin" />
          抓取中...
        </>
      ) : (
        <>
          <RefreshCw className="size-4" />
          立即获取
        </>
      )}
    </button>
  );
}
