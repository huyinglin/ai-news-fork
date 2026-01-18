/**
 * Subscription Card Component
 * SignalRank Dark Theme
 */

'use client';

import {
  ExternalLink,
  FileText,
  MoreHorizontal,
  Pause,
  Play,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { api } from '~/trpc/react';
import { CycleSelector } from './CycleSelector';
import { UpdateProgress } from './UpdateProgress';

type SubscriptionStatus = 'ACTIVE' | 'PAUSED' | 'ERROR';
type UpdateCycle = 'DAILY' | 'WEEKLY';

interface SubscriptionCardProps {
  id: string;
  repoOwner: string;
  repoName: string;
  repoUrl: string;
  status: SubscriptionStatus;
  updateCycle: UpdateCycle;
  lastFetchedAt: Date | null;
  reportCount?: number;
  onDeleted?: () => void;
}

const statusColors: Record<SubscriptionStatus, { bg: string; text: string; border: string }> = {
  ACTIVE: { bg: 'rgba(34, 197, 94, 0.15)', text: '#22c55e', border: 'rgba(34, 197, 94, 0.3)' },
  PAUSED: { bg: 'rgba(234, 179, 8, 0.15)', text: '#eab308', border: 'rgba(234, 179, 8, 0.3)' },
  ERROR: { bg: 'rgba(239, 68, 68, 0.15)', text: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' },
};

const statusLabels: Record<SubscriptionStatus, string> = {
  ACTIVE: '活跃',
  PAUSED: '暂停',
  ERROR: '错误',
};

export function SubscriptionCard({
  id,
  repoOwner,
  repoName,
  repoUrl,
  status,
  updateCycle,
  lastFetchedAt,
  reportCount = 0,
  onDeleted,
}: SubscriptionCardProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [currentWorkflowId, setCurrentWorkflowId] = useState<string | null>(null);
  const [showMenu, setShowMenu] = useState(false);

  const utils = api.useUtils();

  const triggerUpdate = api.subscription.triggerUpdate.useMutation({
    onSuccess: (data) => {
      setCurrentWorkflowId(data.workflowId);
      setIsUpdating(true);
    },
    onError: () => {
      setIsUpdating(false);
    },
  });

  const handleUpdateComplete = (success: boolean) => {
    setIsUpdating(false);
    setCurrentWorkflowId(null);
    if (success) {
      void utils.subscription.list.invalidate();
      void utils.subscription.stats.invalidate();
    }
  };

  const handleTriggerUpdate = () => {
    if (status === 'PAUSED') return;
    triggerUpdate.mutate({ id });
    setShowMenu(false);
  };

  const toggleStatus = api.subscription.toggleStatus.useMutation({
    onSuccess: () => {
      void utils.subscription.list.invalidate();
      void utils.subscription.stats.invalidate();
    },
  });

  const updateCycleMutation = api.subscription.update.useMutation({
    onSuccess: () => {
      void utils.subscription.list.invalidate();
    },
  });

  const handleCycleChange = (newCycle: UpdateCycle) => {
    updateCycleMutation.mutate({ id, updateCycle: newCycle });
  };

  const deleteSubscription = api.subscription.delete.useMutation({
    onSuccess: () => {
      void utils.subscription.list.invalidate();
      void utils.subscription.stats.invalidate();
      onDeleted?.();
    },
  });

  const handleToggleStatus = () => {
    toggleStatus.mutate({ id });
    setShowMenu(false);
  };

  const handleDelete = () => {
    if (confirm('确定要删除此订阅吗？')) {
      setIsDeleting(true);
      deleteSubscription.mutate({ id });
    }
    setShowMenu(false);
  };

  const statusStyle = statusColors[status];

  return (
    <div
      className="group relative cursor-pointer rounded-xl p-5 transition-all duration-300"
      style={{
        background: '#111111',
        border: '1px solid #1a1a1a',
        opacity: isDeleting ? 0.5 : 1,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = '#151515';
        e.currentTarget.style.borderColor = 'rgba(59, 130, 246, 0.3)';
        e.currentTarget.style.boxShadow = '0 4px 20px rgba(0, 0, 0, 0.3)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = '#111111';
        e.currentTarget.style.borderColor = '#1a1a1a';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {/* Header */}
      <div className="flex items-start justify-between pb-3">
        <div className="space-y-2">
          <a
            href={repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium transition-colors"
            style={{ color: '#fafafa' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = '#3b82f6';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = '#fafafa';
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {repoOwner}/{repoName}
            <ExternalLink className="size-3" style={{ color: '#52525b' }} />
          </a>
          <div className="flex items-center gap-2">
            <span
              className="rounded-full px-2.5 py-0.5 text-xs font-medium"
              style={{
                background: statusStyle.bg,
                color: statusStyle.text,
                border: `1px solid ${statusStyle.border}`,
              }}
            >
              {statusLabels[status]}
            </span>
            <CycleSelector
              value={updateCycle}
              onChange={handleCycleChange}
              disabled={updateCycleMutation.isPending || isUpdating}
              size="sm"
            />
          </div>
        </div>

        {/* Menu */}
        <div className="relative">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setShowMenu(!showMenu);
            }}
            className="rounded-lg p-1.5 transition-colors"
            style={{ color: '#52525b' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#1a1a1a';
              e.currentTarget.style.color = '#a1a1aa';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = '#52525b';
            }}
          >
            <MoreHorizontal className="size-4" />
          </button>

          {showMenu && (
            <>
              {/* Backdrop */}
              <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
              {/* Menu Content */}
              <div
                className="absolute right-0 top-8 z-50 min-w-[160px] rounded-lg py-1 shadow-xl"
                style={{
                  background: '#1a1a1a',
                  border: '1px solid #27272a',
                }}
              >
                <Link
                  href={`/subscriptions/${id}`}
                  className="flex items-center gap-2 px-3 py-2 text-sm transition-colors"
                  style={{ color: '#a1a1aa' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#252525';
                    e.currentTarget.style.color = '#fafafa';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.color = '#a1a1aa';
                  }}
                  onClick={() => setShowMenu(false)}
                >
                  <FileText className="size-4" />
                  查看详情
                </Link>
                <button
                  onClick={handleTriggerUpdate}
                  disabled={status === 'PAUSED' || isUpdating || triggerUpdate.isPending}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  style={{ color: '#a1a1aa' }}
                  onMouseEnter={(e) => {
                    if (status !== 'PAUSED' && !isUpdating && !triggerUpdate.isPending) {
                      e.currentTarget.style.background = '#252525';
                      e.currentTarget.style.color = '#fafafa';
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.color = '#a1a1aa';
                  }}
                >
                  <RefreshCw className="size-4" />
                  {status === 'ERROR' ? '重试' : '立即更新'}
                </button>
                <button
                  onClick={handleToggleStatus}
                  disabled={toggleStatus.isPending || isUpdating}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  style={{ color: '#a1a1aa' }}
                  onMouseEnter={(e) => {
                    if (!toggleStatus.isPending && !isUpdating) {
                      e.currentTarget.style.background = '#252525';
                      e.currentTarget.style.color = '#fafafa';
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.color = '#a1a1aa';
                  }}
                >
                  {status === 'ACTIVE' ? (
                    <>
                      <Pause className="size-4" />
                      暂停
                    </>
                  ) : (
                    <>
                      <Play className="size-4" />
                      恢复
                    </>
                  )}
                </button>
                <div className="my-1 h-px" style={{ background: '#27272a' }} />
                <button
                  onClick={handleDelete}
                  disabled={deleteSubscription.isPending || isDeleting || isUpdating}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  style={{ color: '#ef4444' }}
                  onMouseEnter={(e) => {
                    if (!deleteSubscription.isPending && !isDeleting && !isUpdating) {
                      e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <Trash2 className="size-4" />
                  删除
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 text-sm" style={{ color: '#71717a' }}>
        <span>
          报告:{' '}
          <span className="font-medium" style={{ color: '#fafafa' }}>
            {reportCount}
          </span>
        </span>
        {lastFetchedAt && (
          <span>
            更新:{' '}
            <span className="font-medium" style={{ color: '#fafafa' }}>
              {new Date(lastFetchedAt).toLocaleDateString()}
            </span>
          </span>
        )}
      </div>

      {/* Update Progress */}
      {isUpdating && currentWorkflowId && (
        <div className="mt-3 pt-3" style={{ borderTop: '1px solid #1a1a1a' }}>
          <UpdateProgress workflowId={currentWorkflowId} onComplete={handleUpdateComplete} />
        </div>
      )}
    </div>
  );
}
