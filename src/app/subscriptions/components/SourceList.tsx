/**
 * Source List Component
 * Feature: Unified Subscription Management
 *
 * List of subscription sources with filtering and search
 */

'use client';

import { Button, Input } from 'antd';
import { AnimatePresence, motion } from 'framer-motion';
import { Inbox, Loader2, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import type {
  SubscriptionSourceStatus,
  SubscriptionSourceType,
} from '~/server/api/schemas/subscriptionSource';
import { api } from '~/trpc/react';
import { AddSourceDialog } from './AddSourceDialog';
import { SourceCard } from './SourceCard';
import { SourceTypeFilter } from './SourceTypeFilter';

interface SourceListProps {
  initialType?: SubscriptionSourceType | 'ALL';
}

export function SourceList({ initialType = 'ALL' }: SourceListProps) {
  const [selectedType, setSelectedType] = useState<SubscriptionSourceType | 'ALL'>(initialType);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<SubscriptionSourceStatus | 'ALL'>('ALL');
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);

  // Fetch sources
  const {
    data: sourcesData,
    isLoading,
    refetch,
  } = api.subscriptionSource.list.useQuery({
    type: selectedType === 'ALL' ? undefined : selectedType,
    status: statusFilter === 'ALL' ? undefined : statusFilter,
    search: searchQuery || undefined,
  });

  // Fetch stats for type counts
  const { data: stats } = api.subscriptionSource.getStats.useQuery();

  // Compute counts for filter tabs
  const typeCounts: Record<SubscriptionSourceType | 'ALL', number> = {
    ALL: stats?.totalSources ?? 0,
    GITHUB_REPO: stats?.byType.GITHUB_REPO ?? 0,
    YOUTUBE_CHANNEL: stats?.byType.YOUTUBE_CHANNEL ?? 0,
    HACKER_NEWS: stats?.byType.HACKER_NEWS ?? 0,
    ARXIV: stats?.byType.ARXIV ?? 0,
    RSS_FEED: stats?.byType.RSS_FEED ?? 0,
  };

  const sources = sourcesData?.items ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">订阅源管理</h1>
          <p className="mt-1 text-sm text-zinc-400">管理所有数据源的订阅和同步设置</p>
        </div>
        <Button
          type="primary"
          onClick={() => setIsAddDialogOpen(true)}
          className="bg-blue-600 hover:bg-blue-700"
          icon={<Plus className="h-4 w-4" />}
        >
          添加订阅源
        </Button>
      </div>

      {/* Type Filter */}
      <SourceTypeFilter value={selectedType} onChange={setSelectedType} counts={typeCounts} />

      {/* Search and Status Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex-1">
          <Input
            placeholder="搜索订阅源..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            prefix={<Search className="h-4 w-4 text-zinc-500" />}
          />
        </div>
        <div className="flex gap-2">
          {(['ALL', 'ACTIVE', 'PAUSED', 'ERROR'] as const).map((status) => (
            <Button
              key={status}
              type={statusFilter === status ? 'primary' : 'default'}
              size="small"
              onClick={() => setStatusFilter(status)}
              className={
                statusFilter === status
                  ? 'bg-blue-600 hover:bg-blue-700'
                  : 'border-zinc-700 bg-transparent text-zinc-400 hover:bg-zinc-800 hover:text-white'
              }
            >
              {status === 'ALL' && '全部状态'}
              {status === 'ACTIVE' && '运行中'}
              {status === 'PAUSED' && '已暂停'}
              {status === 'ERROR' && '出错'}
            </Button>
          ))}
        </div>
      </div>

      {/* Sources Grid */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-zinc-500" />
        </div>
      ) : sources.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30"
        >
          <Inbox className="h-12 w-12 text-zinc-600" />
          <p className="mt-4 text-zinc-400">
            {searchQuery || selectedType !== 'ALL' || statusFilter !== 'ALL'
              ? '没有找到匹配的订阅源'
              : '还没有添加任何订阅源'}
          </p>
          <Button
            type="default"
            onClick={() => setIsAddDialogOpen(true)}
            className="mt-4 border-zinc-700 bg-transparent text-zinc-300 hover:bg-zinc-800"
            icon={<Plus className="h-4 w-4" />}
          >
            添加第一个订阅源
          </Button>
        </motion.div>
      ) : (
        <motion.div layout className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {sources.map((source) => (
              <SourceCard key={source.id} source={source} onRefresh={() => refetch()} />
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Stats Summary */}
      {stats && stats.totalSources > 0 && (
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-sm text-zinc-500">总订阅源</p>
              <p className="mt-1 text-2xl font-semibold text-white">{stats.totalSources}</p>
            </div>
            <div>
              <p className="text-sm text-zinc-500">运行中</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-400">
                {stats.byStatus.ACTIVE ?? 0}
              </p>
            </div>
            <div>
              <p className="text-sm text-zinc-500">已暂停</p>
              <p className="mt-1 text-2xl font-semibold text-zinc-400">
                {stats.byStatus.PAUSED ?? 0}
              </p>
            </div>
            <div>
              <p className="text-sm text-zinc-500">出错</p>
              <p className="mt-1 text-2xl font-semibold text-red-400">
                {stats.byStatus.ERROR ?? 0}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Add Source Dialog */}
      <AddSourceDialog
        open={isAddDialogOpen}
        onOpenChange={setIsAddDialogOpen}
        onSuccess={() => refetch()}
      />
    </div>
  );
}
