/**
 * Fetch Status Component for Twitter
 * SignalRank Dark Theme
 */

'use client';

import { CheckCircle2, Clock, XCircle } from 'lucide-react';

import { api } from '~/trpc/react';

export function FetchStatus() {
  const { data: job, isLoading } = api.twitter.getLatestJob.useQuery();

  if (isLoading) {
    return (
      <div
        className="inline-flex animate-pulse items-center gap-3 rounded-full px-4 py-2"
        style={{ background: '#111111', border: '1px solid #1a1a1a' }}
      >
        <div className="size-4 rounded-full" style={{ background: '#27272a' }} />
        <div className="h-4 w-32 rounded" style={{ background: '#27272a' }} />
      </div>
    );
  }

  if (!job) {
    return (
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm"
        style={{
          background: 'rgba(113, 113, 122, 0.1)',
          border: '1px solid rgba(113, 113, 122, 0.2)',
          color: '#71717a',
        }}
      >
        <Clock className="size-4" />
        <span>尚未进行任何抓取</span>
      </div>
    );
  }

  const isSuccess = job.status === 'COMPLETED';
  const isFailed = job.status === 'FAILED';

  return (
    <div
      className="inline-flex flex-wrap items-center gap-3 rounded-full px-4 py-2 text-sm"
      style={{
        background: isSuccess
          ? 'rgba(34, 197, 94, 0.1)'
          : isFailed
            ? 'rgba(239, 68, 68, 0.1)'
            : 'rgba(29, 161, 242, 0.1)',
        border: `1px solid ${
          isSuccess
            ? 'rgba(34, 197, 94, 0.3)'
            : isFailed
              ? 'rgba(239, 68, 68, 0.3)'
              : 'rgba(29, 161, 242, 0.3)'
        }`,
      }}
    >
      {isSuccess ? (
        <CheckCircle2 className="size-4" style={{ color: '#22c55e' }} />
      ) : isFailed ? (
        <XCircle className="size-4" style={{ color: '#ef4444' }} />
      ) : (
        <Clock className="size-4" style={{ color: '#1DA1F2' }} />
      )}

      <span style={{ color: isSuccess ? '#22c55e' : isFailed ? '#ef4444' : '#1DA1F2' }}>
        {isSuccess ? '抓取成功' : isFailed ? '抓取失败' : '进行中'}
      </span>

      {job.completedAt && (
        <span style={{ color: '#71717a' }}>
          {new Date(job.completedAt).toLocaleString('zh-CN', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      )}

      {isSuccess && (
        <>
          <span style={{ color: '#52525b' }}>•</span>
          <span style={{ color: '#a1a1aa' }}>
            {job.followingsCount} 用户 / {job.tweetsCount} 推文
          </span>
        </>
      )}

      {isFailed && job.errorMessage && (
        <>
          <span style={{ color: '#52525b' }}>•</span>
          <span style={{ color: '#f87171' }} className="max-w-xs truncate">
            {job.errorMessage}
          </span>
        </>
      )}
    </div>
  );
}
