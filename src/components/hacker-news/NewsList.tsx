/**
 * News List Component for Hacker News
 * SignalRank Dark Theme
 */

'use client';

import { Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { api } from '~/trpc/react';
import { EmptyState } from './EmptyState';
import { NewsCard } from './NewsCard';

interface NewsListProps {
  sortBy?: 'hotRank' | 'fetchedAt' | 'hnScore';
}

export function NewsList({ sortBy = 'hotRank' }: NewsListProps) {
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
  } = api.hackerNews.list.useInfiniteQuery(
    { pageSize: 20, sortBy, sortOrder: 'desc' },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor,
    }
  );

  const stats = api.hackerNews.stats.useQuery();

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
    return (
      <div className="space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="animate-pulse rounded-xl p-5"
            style={{ background: '#111111', border: '1px solid #1a1a1a' }}
          >
            <div className="space-y-3">
              <div className="h-5 w-4/5 rounded" style={{ background: '#1a1a1a' }} />
              <div className="h-3 w-24 rounded" style={{ background: '#1a1a1a' }} />
              <div className="h-4 w-full rounded" style={{ background: '#1a1a1a' }} />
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

  const items = data?.pages.flatMap((page) => page.items) ?? [];

  if (items.length === 0) {
    return <EmptyState />;
  }

  return (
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
            总数{' '}
            <span className="font-medium" style={{ color: '#fafafa' }}>
              {stats.data.total}
            </span>
          </span>
          <span style={{ color: '#71717a' }}>
            今日新增{' '}
            <span className="font-medium" style={{ color: '#f97316' }}>
              {stats.data.todayCount}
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

      {/* News list */}
      <div className="space-y-3">
        {items.map((item, index) => (
          <NewsCard
            key={`${item.id}-${index}`}
            id={item.id}
            hnStoryId={item.hnStoryId}
            title={item.title}
            url={item.url}
            summary={item.summary}
            hnScore={item.hnScore}
            commentCount={item.commentCount}
            author={item.author}
            hnPublishedAt={item.hnPublishedAt}
            hotRank={item.hotRank}
            contentAvailable={item.contentAvailable}
          />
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
          <span className="text-sm" style={{ color: '#52525b' }}>
            没有更多了
          </span>
        ) : null}
      </div>
    </div>
  );
}
