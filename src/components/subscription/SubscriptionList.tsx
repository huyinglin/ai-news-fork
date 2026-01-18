/**
 * Subscription List Component
 * SignalRank Dark Theme
 */

'use client';

import { motion } from 'framer-motion';
import { GitFork, Loader2 } from 'lucide-react';
import { useState } from 'react';

import { api } from '~/trpc/react';
import { AddSubscriptionDialog } from './AddSubscriptionDialog';
import { SubscriptionCard } from './SubscriptionCard';

type SubscriptionStatus = 'ACTIVE' | 'PAUSED' | 'ERROR';

interface SubscriptionListProps {
  initialStatus?: SubscriptionStatus;
}

const statusFilters = [
  { value: undefined, label: '全部' },
  { value: 'ACTIVE' as const, label: '活跃' },
  { value: 'PAUSED' as const, label: '暂停' },
] as const;

// Animation variants
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.1,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.6,
      ease: 'easeOut' as const,
    },
  },
};

const glowVariants = {
  initial: { opacity: 0.5 },
  animate: {
    opacity: [0.5, 1, 0.5],
    transition: {
      duration: 3,
      repeat: Infinity,
      ease: 'easeInOut' as const,
    },
  },
};

export function SubscriptionList({ initialStatus }: SubscriptionListProps) {
  const [status, setStatus] = useState<SubscriptionStatus | undefined>(initialStatus);

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isError, error } =
    api.subscription.list.useInfiniteQuery(
      { limit: 12, status },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor,
      }
    );

  const stats = api.subscription.stats.useQuery();

  if (isLoading) {
    return (
      <div className="space-y-10">
        {/* Header Skeleton */}
        <div className="space-y-4">
          <div className="h-4 w-32 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
          <div className="h-12 w-64 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
          <div className="h-6 w-48 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
        </div>
        {/* Cards Skeleton */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="animate-pulse rounded-xl p-6"
              style={{ background: '#111111', border: '1px solid #1a1a1a' }}
            >
              <div className="h-5 w-3/4 rounded mb-3" style={{ background: '#1a1a1a' }} />
              <div className="h-4 w-1/2 rounded mb-4" style={{ background: '#1a1a1a' }} />
              <div className="h-8 w-full rounded" style={{ background: '#1a1a1a' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div
        className="rounded-xl p-6 text-center"
        style={{
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
        }}
      >
        <p style={{ color: '#f87171' }}>加载订阅失败: {error.message}</p>
      </div>
    );
  }

  const subscriptions = data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-10"
    >
      {/* Hero Header */}
      <motion.header variants={itemVariants} className="relative">
        {/* Decorative glow */}
        <motion.div
          variants={glowVariants}
          initial="initial"
          animate="animate"
          className="pointer-events-none absolute -left-20 -top-20 size-40 rounded-full blur-[100px]"
          style={{ background: 'rgba(59, 130, 246, 0.3)' }}
        />

        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-4">
            {/* Eyebrow */}
            <div className="flex items-center gap-2">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.3, type: 'spring' }}
                className="flex items-center gap-2 rounded-full px-3 py-1"
                style={{
                  background: 'rgba(59, 130, 246, 0.15)',
                  border: '1px solid rgba(59, 130, 246, 0.3)',
                }}
              >
                <GitFork className="size-3" style={{ color: '#3b82f6' }} />
                <span
                  className="text-xs font-medium uppercase tracking-wider"
                  style={{ color: '#3b82f6' }}
                >
                  Subscriptions
                </span>
              </motion.div>
            </div>

            {/* Main Headline */}
            <h1
              style={{
                fontFamily: 'var(--font-playfair), Georgia, serif',
                color: '#fafafa',
                letterSpacing: '-0.03em',
                fontSize: 'clamp(2.5rem, 5vw, 4rem)',
                lineHeight: 1.1,
                fontWeight: 700,
              }}
            >
              <span className="block">订阅</span>
              <span className="block" style={{ color: '#3b82f6' }}>
                管理
              </span>
            </h1>

            {/* Subtitle */}
            <p
              className="max-w-md text-lg leading-relaxed"
              style={{
                fontFamily: 'var(--font-inter), sans-serif',
                color: '#a1a1aa',
              }}
            >
              追踪您关注的 GitHub 仓库动态
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-4">
            <AddSubscriptionDialog />
          </div>
        </div>
      </motion.header>

      {/* Divider */}
      <motion.div
        variants={itemVariants}
        className="h-px"
        style={{
          background: 'linear-gradient(90deg, transparent, #27272a, transparent)',
        }}
      />

      {/* Stats and filters */}
      <motion.div
        variants={itemVariants}
        className="flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-4 text-sm">
          {stats.data && (
            <>
              <span style={{ color: '#71717a' }}>
                总计{' '}
                <span className="font-medium" style={{ color: '#fafafa' }}>
                  {stats.data.total}
                </span>
              </span>
              <span style={{ color: '#71717a' }}>
                活跃{' '}
                <span className="font-medium" style={{ color: '#22c55e' }}>
                  {stats.data.active}
                </span>
              </span>
              <span style={{ color: '#71717a' }}>
                暂停{' '}
                <span className="font-medium" style={{ color: '#eab308' }}>
                  {stats.data.paused}
                </span>
              </span>
              {stats.data.error > 0 && (
                <span style={{ color: '#71717a' }}>
                  错误{' '}
                  <span className="font-medium" style={{ color: '#ef4444' }}>
                    {stats.data.error}
                  </span>
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex gap-1 rounded-xl p-1" style={{ background: '#111111' }}>
          {statusFilters.map((filter) => (
            <button
              key={filter.label}
              onClick={() => setStatus(filter.value)}
              className="rounded-lg px-4 py-2 text-sm font-medium transition-all"
              style={{
                background: status === filter.value ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                border:
                  status === filter.value
                    ? '1px solid rgba(59, 130, 246, 0.3)'
                    : '1px solid transparent',
                color: status === filter.value ? '#3b82f6' : '#71717a',
              }}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </motion.div>

      {/* Subscriptions grid */}
      <motion.div variants={itemVariants}>
        {subscriptions.length === 0 ? (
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
              <GitFork className="size-8" style={{ color: '#52525b' }} />
            </div>
            <h3 className="mb-2 text-lg font-medium" style={{ color: '#fafafa' }}>
              暂无订阅
            </h3>
            <p className="mb-6 text-sm" style={{ color: '#71717a' }}>
              开始订阅 GitHub 仓库以追踪更新动态
            </p>
            <AddSubscriptionDialog />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {subscriptions.map((sub, index) => (
                <motion.div
                  key={`${sub.id}-${index}`}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 + index * 0.05 }}
                >
                  <SubscriptionCard
                    id={sub.id}
                    repoOwner={sub.repoOwner}
                    repoName={sub.repoName}
                    repoUrl={sub.repoUrl}
                    status={sub.status}
                    updateCycle={sub.updateCycle}
                    lastFetchedAt={sub.lastFetchedAt}
                    reportCount={sub._count.reports}
                  />
                </motion.div>
              ))}
            </div>

            {/* Load more button */}
            {hasNextPage && (
              <div className="flex justify-center pt-6">
                <button
                  onClick={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                  className="flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50"
                  style={{
                    background: 'transparent',
                    color: '#a1a1aa',
                    border: '1px solid #27272a',
                  }}
                  onMouseEnter={(e) => {
                    if (!isFetchingNextPage) {
                      e.currentTarget.style.background = '#1a1a1a';
                      e.currentTarget.style.color = '#fafafa';
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.color = '#a1a1aa';
                  }}
                >
                  {isFetchingNextPage ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      加载中...
                    </>
                  ) : (
                    '加载更多'
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
