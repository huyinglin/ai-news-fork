/**
 * Trending Developer List Component
 * SignalRank Dark Theme
 */

'use client';

import { motion, useInView } from 'framer-motion';
import { Loader2, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { api } from '~/trpc/react';
import type { DateRange } from './DateRangeSelector';
import { DeveloperCard } from './DeveloperCard';
import { EmptyState } from './EmptyState';

interface DeveloperListProps {
  dateRange: DateRange;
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

export function DeveloperList({ dateRange }: DeveloperListProps) {
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const { data, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, isError, error } =
    api.trending.listDevelopers.useInfiniteQuery(
      { dateRange, pageSize: 20 },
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

  const allItems = data?.pages.flatMap((page) => page.items) ?? [];
  const sponsorableCount = allItems.filter((dev) => dev.sponsorable).length;
  const totalCounter = useCountUp(allItems.length);
  const sponsorableCounter = useCountUp(sponsorableCount);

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
    return <EmptyState type="developers" />;
  }

  return (
    <div className="space-y-8">
      {/* Stats Row */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="grid grid-cols-2 gap-4"
      >
        {/* Total Developers */}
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
            <Users className="size-3.5" />
            热门开发者
          </div>
          <div
            className="mt-2 text-3xl font-semibold tabular-nums"
            style={{
              fontFamily: 'var(--font-playfair), Georgia, serif',
              color: '#fafafa',
            }}
          >
            <span ref={totalCounter.ref}>{totalCounter.count}</span>
          </div>
        </div>

        {/* Sponsorable */}
        <div
          className="rounded-2xl p-6"
          style={{
            background: 'rgba(236, 72, 153, 0.05)',
            border: '1px solid rgba(236, 72, 153, 0.2)',
          }}
        >
          <div
            className="flex items-center gap-2 text-xs uppercase tracking-wider"
            style={{ color: '#ec4899' }}
          >
            <span className="text-lg">♥</span>
            可赞助
          </div>
          <div
            className="mt-2 text-3xl font-semibold tabular-nums"
            style={{
              fontFamily: 'var(--font-playfair), Georgia, serif',
              color: '#ec4899',
            }}
          >
            <span ref={sponsorableCounter.ref}>{sponsorableCounter.count}</span>
          </div>
        </div>
      </motion.div>

      {/* Developer Cards */}
      <div className="space-y-4">
        {allItems.map((developer, index) => (
          <DeveloperCard
            key={`${developer.id}-${index}`}
            id={developer.id}
            username={developer.username}
            profileUrl={developer.profileUrl}
            avatarUrl={developer.avatarUrl}
            name={developer.name}
            introCn={developer.introCn}
            sponsorable={developer.sponsorable}
            popularRepo={developer.popularRepo}
            popularRepoUrl={developer.popularRepoUrl}
            popularRepoDesc={developer.popularRepoDesc}
            index={index}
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
          已显示全部 {allItems.length} 位开发者
        </p>
      )}
    </div>
  );
}
