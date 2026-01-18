/**
 * Fetch Status Component
 * SignalRank Dark Theme
 */

'use client';

import { motion } from 'framer-motion';
import { AlertCircle, Check, Clock } from 'lucide-react';

import { api } from '~/trpc/react';

export function FetchStatus() {
  const { data: job, isLoading } = api.trending.getLatestJob.useQuery(undefined, {
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  if (isLoading || !job) {
    return null;
  }

  const isCompleted = job.status === 'COMPLETED';
  const isFailed = job.status === 'FAILED';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="inline-flex items-center gap-4 rounded-full px-4 py-2"
      style={{
        background: '#111111',
        border: '1px solid #27272a',
      }}
    >
      {isCompleted && (
        <>
          <span className="inline-flex items-center gap-1.5 text-sm" style={{ color: '#a855f7' }}>
            <Check className="size-3.5" />
            上次获取成功
          </span>
          <span className="inline-flex items-center gap-1.5 text-sm" style={{ color: '#71717a' }}>
            <Clock className="size-3.5" />
            {formatTimeAgo(new Date(job.completedAt || job.startedAt))}
          </span>
          {(job.repoCount > 0 || job.devCount > 0) && (
            <span className="text-sm" style={{ color: '#52525b' }}>
              共 {job.repoCount} 个仓库，{job.devCount} 位开发者
            </span>
          )}
        </>
      )}
      {isFailed && (
        <span className="inline-flex items-center gap-1.5 text-sm" style={{ color: '#f87171' }}>
          <AlertCircle className="size-3.5" />
          上次获取失败{job.errorMessage && `：${job.errorMessage}`}
        </span>
      )}
    </motion.div>
  );
}

function formatTimeAgo(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 1) {
    return '刚刚';
  } else if (diffMins < 60) {
    return `${diffMins} 分钟前`;
  } else if (diffHours < 24) {
    return `${diffHours} 小时前`;
  } else if (diffDays < 7) {
    return `${diffDays} 天前`;
  } else {
    return date.toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
