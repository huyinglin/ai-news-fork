/**
 * Tweet List Component for Twitter
 * SignalRank Dark Theme - With Date Groups and Chronological Scrubber
 */

'use client';

import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChronologicalScrubber, type TimeSection } from '~/components/youtube';
import { api } from '~/trpc/react';
import { EmptyState } from './EmptyState';
import { TweetCard } from './TweetCard';

interface TweetListProps {
  sortBy?: 'hotRank' | 'tweetedAt' | 'likeCount';
}

/**
 * Format date to relative or absolute label
 */
function formatDateLabel(date: Date): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
  const targetDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (targetDate.getTime() === today.getTime()) {
    return '今天';
  }
  if (targetDate.getTime() === yesterday.getTime()) {
    return '昨天';
  }

  // Within this week
  const daysDiff = Math.floor((today.getTime() - targetDate.getTime()) / (24 * 60 * 60 * 1000));
  if (daysDiff < 7) {
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    return weekdays[date.getDay()] ?? '';
  }

  // Format as date
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

/**
 * Get date key for grouping (YYYY-MM-DD)
 */
function getDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function TweetList({ sortBy = 'hotRank' }: TweetListProps) {
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [activeSectionId, setActiveSectionId] = useState<string>('');

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    error,
    refetch,
  } = api.twitter.list.useInfiniteQuery(
    { pageSize: 20, sortBy, sortOrder: 'desc' },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor,
    }
  );

  const stats = api.twitter.stats.useQuery();

  // Flatten all pages into a single array
  const items = useMemo(() => {
    if (!data) return [];
    return data.pages.flatMap((page) => page.items);
  }, [data]);

  // Group tweets by date
  const tweetsByDate = useMemo(() => {
    const groups = new Map<string, typeof items>();

    for (const item of items) {
      const date = new Date(item.tweetedAt);
      const dateKey = getDateKey(date);

      if (!groups.has(dateKey)) {
        groups.set(dateKey, []);
      }
      groups.get(dateKey)!.push(item);
    }

    // Sort by date descending
    return Array.from(groups.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dateKey, tweets]) => ({
        dateKey,
        label: formatDateLabel(new Date(dateKey)),
        tweets,
      }));
  }, [items]);

  // Calculate time sections for scrubber
  const timeSections = useMemo((): TimeSection[] => {
    const sections: TimeSection[] = [];
    let offset = 0;

    for (const group of tweetsByDate) {
      sections.push({
        id: group.dateKey,
        label: group.label,
        offset,
      });
      // Estimate height: header (40px) + tweets (180px each) + gap
      offset += 40 + group.tweets.length * 180;
    }

    return sections;
  }, [tweetsByDate]);

  // Infinite scroll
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

  // Register section refs for scrubber
  const setSectionRef = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) {
      sectionRefs.current.set(id, el);
    } else {
      sectionRefs.current.delete(id);
    }
  }, []);

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="animate-pulse rounded-xl p-5"
            style={{ background: '#111111', border: '1px solid #1a1a1a' }}
          >
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-full" style={{ background: '#1a1a1a' }} />
                <div className="space-y-1">
                  <div className="h-4 w-24 rounded" style={{ background: '#1a1a1a' }} />
                  <div className="h-3 w-16 rounded" style={{ background: '#1a1a1a' }} />
                </div>
              </div>
              <div className="h-4 w-full rounded" style={{ background: '#1a1a1a' }} />
              <div className="h-4 w-4/5 rounded" style={{ background: '#1a1a1a' }} />
              <div className="flex gap-4 pt-1">
                <div className="h-3 w-10 rounded" style={{ background: '#1a1a1a' }} />
                <div className="h-3 w-10 rounded" style={{ background: '#1a1a1a' }} />
                <div className="h-3 w-16 rounded" style={{ background: '#1a1a1a' }} />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div
        className="rounded-xl p-6 space-y-3"
        style={{
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
        }}
      >
        <p className="text-sm" style={{ color: '#f87171' }}>
          加载失败: {error.message}
        </p>
        <button
          onClick={() => refetch()}
          className="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          style={{
            background: 'transparent',
            color: '#fafafa',
            border: '1px solid #27272a',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#1a1a1a';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
          }}
        >
          重试
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return <EmptyState />;
  }

  return (
    <>
      {/* Chronological Scrubber */}
      {items.length > 0 && (
        <ChronologicalScrubber
          sections={timeSections}
          activeSectionId={activeSectionId}
          onSectionChange={setActiveSectionId}
        />
      )}

      <div className="space-y-6">
        {/* Stats */}
        {stats.data && (
          <div
            className="inline-flex flex-wrap items-center gap-4 rounded-full px-4 py-2 text-sm"
            style={{
              background: '#111111',
              border: '1px solid #27272a',
            }}
          >
            <span style={{ color: '#71717a' }}>
              推文{' '}
              <span className="font-medium" style={{ color: '#fafafa' }}>
                {stats.data.totalTweets}
              </span>
            </span>
            <span style={{ color: '#71717a' }}>
              用户{' '}
              <span className="font-medium" style={{ color: '#fafafa' }}>
                {stats.data.totalUsers}
              </span>
            </span>
            <span style={{ color: '#71717a' }}>
              今日新增{' '}
              <span className="font-medium" style={{ color: '#1DA1F2' }}>
                {stats.data.todayTweets}
              </span>
            </span>
            {stats.data.lastFetchedAt && (
              <span style={{ color: '#71717a' }}>
                上次抓取{' '}
                <span className="font-medium" style={{ color: '#fafafa' }}>
                  {new Date(stats.data.lastFetchedAt).toLocaleString('zh-CN', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </span>
            )}
          </div>
        )}

        {/* Tweet list grouped by date */}
        <div className="space-y-8">
          {tweetsByDate.map((group) => (
            <div
              key={group.dateKey}
              ref={(el) => setSectionRef(group.dateKey, el)}
              data-section-id={group.dateKey}
            >
              {/* Date Header */}
              <div className="mb-4 flex items-center gap-3">
                <h2 className="text-lg font-semibold" style={{ color: '#a1a1aa' }}>
                  {group.label}
                </h2>
                <div
                  className="h-px flex-1"
                  style={{
                    background: 'linear-gradient(90deg, #27272a, transparent)',
                  }}
                />
                <span className="text-sm" style={{ color: '#52525b' }}>
                  {group.tweets.length} 条推文
                </span>
              </div>

              {/* Tweets in this date group */}
              <div className="space-y-3">
                {group.tweets.map((item, index) => (
                  <TweetCard
                    key={`${item.id}-${index}`}
                    id={item.id}
                    tweetId={item.tweetId}
                    text={item.text}
                    textCn={item.textCn}
                    mediaUrls={item.mediaUrls}
                    likeCount={item.likeCount}
                    retweetCount={item.retweetCount}
                    replyCount={item.replyCount}
                    viewCount={item.viewCount}
                    hotRank={item.hotRank}
                    tweetedAt={item.tweetedAt}
                    author={item.author}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Load more trigger */}
        <div ref={loadMoreRef} className="flex justify-center py-4">
          {isFetchingNextPage ? (
            <div className="flex items-center gap-2" style={{ color: '#71717a' }}>
              <Loader2 className="size-4 animate-spin" />
              <span className="text-sm">加载中...</span>
            </div>
          ) : hasNextPage ? (
            <button
              onClick={() => fetchNextPage()}
              className="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
              style={{
                background: 'transparent',
                color: '#a1a1aa',
                border: '1px solid #27272a',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = '#1a1a1a';
                e.currentTarget.style.color = '#fafafa';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = '#a1a1aa';
              }}
            >
              加载更多
            </button>
          ) : items.length > 0 ? (
            <div className="py-4 text-center">
              <div
                className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm"
                style={{
                  background: '#111111',
                  border: '1px solid #1a1a1a',
                  color: '#52525b',
                }}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: '#52525b' }} />
                已加载全部 {items.length} 条推文
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
