/**
 * Source Card Component
 * Feature: Unified Subscription Management
 *
 * Display a single subscription source with status and actions
 */

'use client';

import type { MenuProps } from 'antd';
import { Button, Dropdown } from 'antd';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  FileText,
  Flame,
  Loader2,
  MoreHorizontal,
  Newspaper,
  Pause,
  Play,
  RefreshCw,
  Rss,
  Settings,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import type {
  SubscriptionSourceStatus,
  SubscriptionSourceType,
  SyncFrequency,
} from '~/server/api/schemas/subscriptionSource';
import { api } from '~/trpc/react';

interface SourceCardProps {
  source: {
    id: string;
    type: SubscriptionSourceType;
    status: SubscriptionSourceStatus;
    name: string;
    description?: string | null;
    iconUrl?: string | null;
    sourceUrl: string;
    syncFrequency: SyncFrequency;
    lastSyncAt?: Date | null;
    nextScheduledAt?: Date | null;
    syncJobs?: Array<{
      id: string;
      status: string;
      itemCount: number;
    }>;
  };
  onEdit?: (source: SourceCardProps['source']) => void;
  onRefresh?: () => void;
}

const SOURCE_TYPE_CONFIG: Record<
  SubscriptionSourceType,
  {
    icon: React.ElementType;
    color: string;
    bgColor: string;
    label: string;
  }
> = {
  GITHUB_REPO: {
    icon: Code2,
    color: 'text-purple-400',
    bgColor: 'bg-purple-500/10',
    label: 'GitHub',
  },
  YOUTUBE_CHANNEL: {
    icon: Flame,
    color: 'text-red-400',
    bgColor: 'bg-red-500/10',
    label: 'YouTube',
  },
  HACKER_NEWS: {
    icon: Newspaper,
    color: 'text-orange-400',
    bgColor: 'bg-orange-500/10',
    label: 'HackerNews',
  },
  ARXIV: {
    icon: FileText,
    color: 'text-blue-400',
    bgColor: 'bg-blue-500/10',
    label: 'arXiv',
  },
  RSS_FEED: {
    icon: Rss,
    color: 'text-amber-400',
    bgColor: 'bg-amber-500/10',
    label: 'RSS',
  },
};

const STATUS_CONFIG: Record<
  SubscriptionSourceStatus,
  {
    icon: React.ElementType;
    color: string;
    label: string;
  }
> = {
  ACTIVE: {
    icon: CheckCircle2,
    color: 'text-emerald-400',
    label: '运行中',
  },
  PAUSED: {
    icon: Pause,
    color: 'text-zinc-400',
    label: '已暂停',
  },
  ERROR: {
    icon: XCircle,
    color: 'text-red-400',
    label: '出错',
  },
  PENDING_SETUP: {
    icon: Clock,
    color: 'text-amber-400',
    label: '待配置',
  },
};

const SYNC_FREQUENCY_LABELS: Record<SyncFrequency, string> = {
  REALTIME: '实时',
  HOURLY: '每小时',
  EVERY_4H: '每 4 小时',
  EVERY_8H: '每 8 小时',
  DAILY: '每天',
  WEEKLY: '每周',
};

function formatRelativeTime(date: Date | null | undefined): string {
  if (!date) return '从未';
  const now = new Date();
  const diff = now.getTime() - new Date(date).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  if (hours < 24) return `${hours} 小时前`;
  return `${days} 天前`;
}

export function SourceCard({ source, onEdit, onRefresh }: SourceCardProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const utils = api.useUtils();

  const toggleStatusMutation = api.subscriptionSource.toggleStatus.useMutation({
    onSuccess: () => {
      void utils.subscriptionSource.list.invalidate();
      void utils.subscriptionSource.getStats.invalidate();
      onRefresh?.();
    },
  });

  const removeMutation = api.subscriptionSource.remove.useMutation({
    onSuccess: () => {
      void utils.subscriptionSource.list.invalidate();
      void utils.subscriptionSource.getStats.invalidate();
      onRefresh?.();
    },
  });

  const triggerSyncMutation = api.subscriptionSource.triggerSync.useMutation({
    onSuccess: () => {
      setIsSyncing(false);
      void utils.subscriptionSource.list.invalidate();
      onRefresh?.();
    },
    onError: () => {
      setIsSyncing(false);
    },
  });

  const typeConfig = SOURCE_TYPE_CONFIG[source.type];
  const statusConfig = STATUS_CONFIG[source.status] ?? STATUS_CONFIG.ACTIVE;
  const TypeIcon = typeConfig.icon;
  const StatusIcon = statusConfig.icon;

  const handleToggleStatus = () => {
    const newStatus = source.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    toggleStatusMutation.mutate({ id: source.id, status: newStatus });
  };

  const handleDelete = () => {
    setIsDeleting(true);
    removeMutation.mutate({ id: source.id });
  };

  const handleSync = () => {
    setIsSyncing(true);
    triggerSyncMutation.mutate({ sourceId: source.id });
  };

  const latestJob = source.syncJobs?.[0];
  const isJobRunning = latestJob?.status === 'IN_PROGRESS';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="group relative rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 transition-all hover:border-zinc-700 hover:bg-zinc-900"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {/* Type Icon */}
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-lg ${typeConfig.bgColor}`}
          >
            <TypeIcon className={`h-5 w-5 ${typeConfig.color}`} />
          </div>

          {/* Info */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="truncate font-medium text-white">{source.name}</h3>
              <span
                className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${statusConfig.color} bg-white/5`}
              >
                <StatusIcon className="h-3 w-3" />
                {statusConfig.label}
              </span>
            </div>
            <p className="mt-0.5 truncate text-sm text-zinc-500">{source.sourceUrl}</p>
          </div>
        </div>

        {/* Actions Menu */}
        <Dropdown
          menu={{
            items: [
              {
                key: 'sync',
                label: '立即同步',
                icon:
                  isSyncing || isJobRunning ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  ),
                disabled: isSyncing || isJobRunning,
                onClick: handleSync,
              },
              {
                key: 'settings',
                label: '设置',
                icon: <Settings className="h-4 w-4" />,
                onClick: () => onEdit?.(source),
              },
              {
                key: 'open',
                label: '打开链接',
                icon: <ExternalLink className="h-4 w-4" />,
                onClick: () => window.open(source.sourceUrl, '_blank'),
              },
              { type: 'divider' },
              {
                key: 'toggle',
                label: source.status === 'ACTIVE' ? '暂停' : '启用',
                icon:
                  source.status === 'ACTIVE' ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4" />
                  ),
                disabled: toggleStatusMutation.isPending,
                onClick: handleToggleStatus,
              },
              {
                key: 'delete',
                label: '删除',
                icon: isDeleting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                ),
                disabled: isDeleting,
                danger: true,
                onClick: handleDelete,
              },
            ] as MenuProps['items'],
          }}
          trigger={['click']}
          placement="bottomRight"
        >
          <Button
            type="text"
            size="small"
            className="h-8 w-8 p-0 opacity-0 transition-opacity group-hover:opacity-100"
          >
            <MoreHorizontal className="h-4 w-4 text-zinc-400" />
          </Button>
        </Dropdown>
      </div>

      {/* Description */}
      {source.description && (
        <p className="mt-3 line-clamp-2 text-sm text-zinc-400">{source.description}</p>
      )}

      {/* Footer */}
      <div className="mt-4 flex items-center justify-between text-xs text-zinc-500">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            <span>{SYNC_FREQUENCY_LABELS[source.syncFrequency] ?? source.syncFrequency}</span>
          </div>
          <div className="flex items-center gap-1">
            <span>上次同步: {formatRelativeTime(source.lastSyncAt)}</span>
          </div>
        </div>

        {/* Sync status indicator */}
        {isJobRunning && (
          <div className="flex items-center gap-1 text-blue-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>同步中...</span>
          </div>
        )}
        {latestJob && latestJob.status === 'COMPLETED' && latestJob.itemCount > 0 && (
          <span className="text-emerald-400">最近获取 {latestJob.itemCount} 条</span>
        )}
      </div>
    </motion.div>
  );
}
