/**
 * Fetch Status Component
 * SignalRank Dark Theme
 */

'use client';

import { motion } from 'framer-motion';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';

import { api } from '~/trpc/react';

export function FetchStatus() {
  const { data: job, isLoading } = api.arxiv.getLatestJob.useQuery();

  if (isLoading || !job) {
    return null;
  }

  const statusConfig = {
    IN_PROGRESS: {
      icon: Clock,
      text: '正在抓取...',
      color: '#3b82f6',
      bgColor: 'rgba(59, 130, 246, 0.1)',
      borderColor: 'rgba(59, 130, 246, 0.2)',
    },
    COMPLETED: {
      icon: CheckCircle2,
      text: `上次成功获取 ${job.itemCount} 篇论文`,
      color: '#00ff88',
      bgColor: 'rgba(0, 255, 136, 0.1)',
      borderColor: 'rgba(0, 255, 136, 0.2)',
    },
    FAILED: {
      icon: XCircle,
      text: job.errorMessage ?? '上次抓取失败',
      color: '#f87171',
      bgColor: 'rgba(248, 113, 113, 0.1)',
      borderColor: 'rgba(248, 113, 113, 0.2)',
    },
  };

  const config = statusConfig[job.status];
  const Icon = config.icon;

  const timeAgo = job.completedAt
    ? formatTimeAgo(new Date(job.completedAt))
    : job.startedAt
      ? formatTimeAgo(new Date(job.startedAt))
      : '';

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-3 rounded-xl px-4 py-3"
      style={{
        background: config.bgColor,
        border: `1px solid ${config.borderColor}`,
      }}
    >
      <Icon className="size-4" style={{ color: config.color }} />
      <span className="text-sm" style={{ color: config.color }}>
        {config.text}
      </span>
      {timeAgo && (
        <>
          <span style={{ color: '#52525b' }}>·</span>
          <span className="text-sm" style={{ color: '#71717a' }}>
            {timeAgo}
          </span>
        </>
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
    return `${diffMins}分钟前`;
  } else if (diffHours < 24) {
    return `${diffHours}小时前`;
  } else if (diffDays < 7) {
    return `${diffDays}天前`;
  } else {
    return date.toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
    });
  }
}
