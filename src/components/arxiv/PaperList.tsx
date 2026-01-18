/**
 * Paper List Component
 * SignalRank Dark Theme - Bento Grid with Counting Stats
 */

'use client';

import { motion, useInView } from 'framer-motion';
import { Calendar, FileText, Loader2, TrendingUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { api } from '~/trpc/react';
import { EmptyState } from './EmptyState';
import { PaperCard } from './PaperCard';

interface PaperListProps {
  sortBy?: 'hotRank' | 'fetchedAt' | 'publishedAt';
}

// Animated counter hook
function useCountUp(end: number, duration: number = 1.5) {
  const [count, setCount] = useState(0);
  const countRef = useRef<HTMLSpanElement>(null);
  const isInView = useInView(countRef, { once: true });

  useEffect(() => {
    if (!isInView) return;

    let startTime: number;
    let animationFrame: number;

    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / (duration * 1000), 1);

      // Easing function for smooth counting
      const easeOutQuart = 1 - (1 - progress) ** 4;
      setCount(Math.floor(easeOutQuart * end));

      if (progress < 1) {
        animationFrame = requestAnimationFrame(animate);
      }
    };

    animationFrame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrame);
  }, [end, duration, isInView]);

  return { count, ref: countRef };
}

// Stats Card Component
function StatCard({
  icon: Icon,
  value,
  label,
  delay = 0,
}: {
  icon: React.ElementType;
  value: number;
  label: string;
  delay?: number;
}) {
  const { count, ref } = useCountUp(value);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.5 }}
      className="flex-1 rounded-xl p-5"
      style={{
        background: '#111111',
        border: '1px solid #27272a',
      }}
    >
      <div className="mb-2 flex items-center gap-2">
        <Icon className="size-4" style={{ color: '#52525b' }} />
        <span
          className="text-xs uppercase tracking-wider"
          style={{
            color: '#52525b',
            fontFamily: 'var(--font-inter), sans-serif',
          }}
        >
          {label}
        </span>
      </div>
      <span
        ref={ref}
        className="text-3xl font-bold"
        style={{
          fontFamily: 'var(--font-playfair), Georgia, serif',
          color: '#fafafa',
        }}
      >
        {count}
      </span>
    </motion.div>
  );
}

// Loading Skeleton
function LoadingSkeleton() {
  return (
    <div className="space-y-8">
      {/* Stats skeleton */}
      <div className="flex gap-4">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex-1 animate-pulse rounded-xl p-5"
            style={{ background: '#111111' }}
          >
            <div className="mb-2 h-4 w-20 rounded" style={{ background: '#27272a' }} />
            <div className="h-8 w-16 rounded" style={{ background: '#27272a' }} />
          </div>
        ))}
      </div>

      {/* Grid skeleton */}
      <div className="grid grid-cols-12 gap-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className={`animate-pulse rounded-2xl p-6 ${i <= 2 ? 'col-span-6 row-span-2' : 'col-span-4'}`}
            style={{ background: '#151515', minHeight: i <= 2 ? '280px' : '200px' }}
          >
            <div className="mb-4 flex gap-2">
              <div className="h-5 w-16 rounded" style={{ background: '#27272a' }} />
              <div className="h-5 w-16 rounded" style={{ background: '#27272a' }} />
            </div>
            <div className="mb-2 h-4 w-24 rounded" style={{ background: '#27272a' }} />
            <div className="mb-4 h-6 w-full rounded" style={{ background: '#27272a' }} />
            <div className="h-4 w-3/4 rounded" style={{ background: '#27272a' }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PaperList({ sortBy = 'hotRank' }: PaperListProps) {
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    error,
    refetch,
  } = api.arxiv.list.useInfiniteQuery(
    { pageSize: 20, sortBy, sortOrder: 'desc' },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor,
    }
  );

  const stats = api.arxiv.stats.useQuery();

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { threshold: 0.1 }
    );

    if (loadMoreRef.current) {
      observer.observe(loadMoreRef.current);
    }

    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (isLoading) {
    return <LoadingSkeleton />;
  }

  if (isError) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="rounded-2xl p-8 text-center"
        style={{
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.2)',
        }}
      >
        <p className="mb-4 text-sm" style={{ color: '#f87171' }}>
          加载失败: {error.message}
        </p>
        <button
          onClick={() => refetch()}
          className="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          style={{
            background: 'rgba(239, 68, 68, 0.2)',
            color: '#f87171',
          }}
        >
          重试
        </button>
      </motion.div>
    );
  }

  const items = data?.pages.flatMap((page) => page.items) ?? [];

  if (items.length === 0) {
    return <EmptyState />;
  }

  return (
    <div className="space-y-8">
      {/* Stats Row */}
      {stats.data && (
        <div className="flex flex-col gap-4 sm:flex-row">
          <StatCard icon={FileText} value={stats.data.total} label="总论文数" delay={0} />
          <StatCard icon={TrendingUp} value={stats.data.weekCount} label="本周新增" delay={0.1} />
          {stats.data.lastFetchedAt && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.5 }}
              className="flex-1 rounded-xl p-5"
              style={{
                background: '#111111',
                border: '1px solid #27272a',
              }}
            >
              <div className="mb-2 flex items-center gap-2">
                <Calendar className="size-4" style={{ color: '#52525b' }} />
                <span
                  className="text-xs uppercase tracking-wider"
                  style={{
                    color: '#52525b',
                    fontFamily: 'var(--font-inter), sans-serif',
                  }}
                >
                  上次抓取
                </span>
              </div>
              <span
                className="text-lg font-medium"
                style={{
                  fontFamily: 'var(--font-inter), sans-serif',
                  color: '#fafafa',
                }}
              >
                {new Date(stats.data.lastFetchedAt).toLocaleString('zh-CN', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </motion.div>
          )}
        </div>
      )}

      {/* Bento Grid */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="grid grid-cols-12 gap-4"
        style={{ gridAutoRows: 'minmax(200px, auto)' }}
      >
        {items.map((item, index) => (
          <PaperCard
            key={`${item.id}-${index}`}
            id={item.id}
            arxivId={item.arxivId}
            title={item.title}
            titleCn={item.titleCn}
            authors={item.authors}
            abstractCn={item.abstractCn}
            conclusions={item.conclusions}
            categories={item.categories}
            pdfUrl={item.pdfUrl}
            arxivUrl={item.arxivUrl}
            publishedAt={item.publishedAt}
            hotRank={item.hotRank}
            index={index}
          />
        ))}
      </motion.div>

      {/* Load more trigger */}
      <div ref={loadMoreRef} className="flex justify-center py-8">
        {isFetchingNextPage ? (
          <div className="flex items-center gap-3">
            <Loader2 className="size-5 animate-spin" style={{ color: '#00ff88' }} />
            <span className="text-sm" style={{ color: '#71717a' }}>
              加载中...
            </span>
          </div>
        ) : hasNextPage ? (
          <button
            onClick={() => fetchNextPage()}
            className="rounded-xl px-6 py-3 text-sm font-medium transition-all hover:scale-105"
            style={{
              background: 'transparent',
              border: '1px solid #27272a',
              color: '#a1a1aa',
            }}
          >
            加载更多
          </button>
        ) : items.length > 0 ? (
          <span className="text-sm" style={{ color: '#52525b' }}>
            没有更多了
          </span>
        ) : null}
      </div>
    </div>
  );
}
