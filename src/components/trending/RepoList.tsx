/**
 * Trending Repository List Component
 * SignalRank Dark Theme - Bento Grid Layout
 */

'use client';

import { motion, useInView } from 'framer-motion';
import { GitFork, Loader2, Star, TrendingUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { api } from '~/trpc/react';
import type { DateRange } from './DateRangeSelector';
import { EmptyState } from './EmptyState';
import { RepoCard } from './RepoCard';

interface RepoListProps {
  dateRange: DateRange;
  language?: string;
}

// Stats counter hook
function useCountUp(end: number, duration: number = 1.5) {
  const [count, setCount] = useState(0);
  const countRef = useRef<HTMLSpanElement>(null);
  const isInView = useInView(countRef, { once: true });

  useEffect(() => {
    if (!isInView || end === 0) return;

    let startTime: number;
    let animationFrame: number;

    const animate = (currentTime: number) => {
      if (!startTime) startTime = currentTime;
      const progress = Math.min((currentTime - startTime) / (duration * 1000), 1);

      // Easing function for smooth animation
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

export function RepoList({ dateRange, language }: RepoListProps) {
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const { data, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, isError, error } =
    api.trending.listRepos.useInfiniteQuery(
      { dateRange, language: language || undefined, pageSize: 20 },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor,
        refetchOnWindowFocus: false,
      }
    );

  // Infinite scroll observer
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { threshold: 0.1 }
    );

    const current = loadMoreRef.current;
    if (current) {
      observer.observe(current);
    }

    return () => {
      if (current) {
        observer.unobserve(current);
      }
    };
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Calculate stats
  const allItems = data?.pages.flatMap((page) => page.items) ?? [];
  const totalStars = allItems.reduce((sum, repo) => sum + repo.stars, 0);
  const totalForks = allItems.reduce((sum, repo) => sum + repo.forks, 0);
  const totalStarsToday = allItems.reduce((sum, repo) => sum + repo.starsToday, 0);

  const starsCounter = useCountUp(totalStars);
  const forksCounter = useCountUp(totalForks);
  const starsTodayCounter = useCountUp(totalStarsToday);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="size-6 animate-spin" style={{ color: '#a855f7' }} />
      </div>
    );
  }

  if (isError) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-2xl py-16 text-center"
        style={{
          background: '#111111',
          border: '1px solid #27272a',
        }}
      >
        <p style={{ color: '#f87171' }}>加载失败</p>
        <p className="mt-1 text-sm" style={{ color: '#71717a' }}>
          {error?.message}
        </p>
      </div>
    );
  }

  if (allItems.length === 0) {
    return <EmptyState type="repos" />;
  }

  return (
    <div className="space-y-8">
      {/* Stats Row */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="grid grid-cols-3 gap-4"
      >
        {/* Total Stars */}
        <div
          className="rounded-2xl p-6"
          style={{
            background: '#111111',
            border: '1px solid #27272a',
          }}
        >
          <div
            className="flex items-center gap-2 text-xs uppercase tracking-wider"
            style={{ color: '#71717a' }}
          >
            <Star className="size-3.5" />总 Stars
          </div>
          <div
            className="mt-2 text-3xl font-semibold tabular-nums"
            style={{
              fontFamily: 'var(--font-playfair), Georgia, serif',
              color: '#fafafa',
            }}
          >
            <span ref={starsCounter.ref}>{formatNumber(starsCounter.count)}</span>
          </div>
        </div>

        {/* Total Forks */}
        <div
          className="rounded-2xl p-6"
          style={{
            background: '#111111',
            border: '1px solid #27272a',
          }}
        >
          <div
            className="flex items-center gap-2 text-xs uppercase tracking-wider"
            style={{ color: '#71717a' }}
          >
            <GitFork className="size-3.5" />总 Forks
          </div>
          <div
            className="mt-2 text-3xl font-semibold tabular-nums"
            style={{
              fontFamily: 'var(--font-playfair), Georgia, serif',
              color: '#fafafa',
            }}
          >
            <span ref={forksCounter.ref}>{formatNumber(forksCounter.count)}</span>
          </div>
        </div>

        {/* Stars Today */}
        <div
          className="rounded-2xl p-6"
          style={{
            background: 'rgba(168, 85, 247, 0.05)',
            border: '1px solid rgba(168, 85, 247, 0.2)',
          }}
        >
          <div
            className="flex items-center gap-2 text-xs uppercase tracking-wider"
            style={{ color: '#a855f7' }}
          >
            <TrendingUp className="size-3.5" />
            今日新增
          </div>
          <div
            className="mt-2 text-3xl font-semibold tabular-nums"
            style={{
              fontFamily: 'var(--font-playfair), Georgia, serif',
              color: '#a855f7',
            }}
          >
            +<span ref={starsTodayCounter.ref}>{formatNumber(starsTodayCounter.count)}</span>
          </div>
        </div>
      </motion.div>

      {/* Repo Cards */}
      <div className="space-y-4">
        {allItems.map((repo, index) => (
          <RepoCard
            key={`${repo.id}-${index}`}
            id={repo.id}
            repoFullName={repo.repoFullName}
            repoUrl={repo.repoUrl}
            description={repo.description}
            descriptionCn={repo.descriptionCn}
            language={repo.language}
            languageColor={repo.languageColor}
            languages={repo.languages}
            stars={repo.stars}
            forks={repo.forks}
            starsToday={repo.starsToday}
            index={index}
            variant="compact"
          />
        ))}
      </div>

      {/* Load More Trigger */}
      <div ref={loadMoreRef} className="h-4" />

      {/* Loading Indicator */}
      {isFetchingNextPage && (
        <div className="flex items-center justify-center py-6">
          <Loader2 className="size-5 animate-spin" style={{ color: '#a855f7' }} />
        </div>
      )}

      {/* End of List */}
      {!hasNextPage && allItems.length > 0 && (
        <p className="py-6 text-center text-sm" style={{ color: '#52525b' }}>
          已显示全部 {allItems.length} 个仓库
        </p>
      )}
    </div>
  );
}

function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toLocaleString();
}
