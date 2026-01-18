/**
 * RSS Item List Component
 * Feature: RSS Feed List Page
 */

'use client';

import { Inbox, Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { api } from '~/trpc/react';
import { RssItemCard } from './RssItemCard';

interface RssItemListProps {
  feedId: string | null;
}

export function RssItemList({ feedId }: RssItemListProps) {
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
  } = api.rssFeed.listItems.useInfiniteQuery(
    { feedId: feedId ?? undefined, pageSize: 20 },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor,
    }
  );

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
              <div className="flex gap-2">
                <div className="h-5 w-16 rounded-full" style={{ background: '#1a1a1a' }} />
                <div className="h-5 w-12 rounded-full" style={{ background: '#1a1a1a' }} />
              </div>
              <div className="h-5 w-4/5 rounded" style={{ background: '#1a1a1a' }} />
              <div className="h-3 w-24 rounded" style={{ background: '#1a1a1a' }} />
              <div className="h-4 w-full rounded" style={{ background: '#1a1a1a' }} />
              <div className="flex gap-4 pt-1">
                <div className="h-3 w-16 rounded" style={{ background: '#1a1a1a' }} />
                <div className="h-3 w-12 rounded" style={{ background: '#1a1a1a' }} />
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
        className="space-y-3 rounded-xl p-6"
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
        >
          重试
        </button>
      </div>
    );
  }

  const allItems = data?.pages.flatMap((page) => page.items) ?? [];

  if (allItems.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-xl py-16"
        style={{ background: '#111111', border: '1px solid #1a1a1a' }}
      >
        <Inbox className="size-12 mb-4" style={{ color: '#3f3f46' }} />
        <p className="text-lg font-medium" style={{ color: '#71717a' }}>
          暂无 RSS 文章
        </p>
        <p className="mt-1 text-sm" style={{ color: '#52525b' }}>
          添加 RSS 订阅源并同步后，文章将显示在这里
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {allItems.map((item, index) => (
        <RssItemCard
          key={`${item.id}-${index}`}
          id={item.id}
          title={item.title}
          titleCn={item.titleCn}
          link={item.link}
          summaryCn={item.summaryCn}
          pubDate={item.pubDate}
          author={item.author}
          categories={item.categories}
          feedName={item.feed.source?.name ?? item.feed.feedTitle ?? 'RSS'}
          feedIconUrl={item.feed.source?.iconUrl ?? null}
        />
      ))}

      {/* Load more trigger */}
      <div ref={loadMoreRef} className="flex justify-center py-4">
        {isFetchingNextPage && (
          <Loader2 className="size-6 animate-spin" style={{ color: '#f59e0b' }} />
        )}
        {!hasNextPage && allItems.length > 0 && (
          <p className="text-sm" style={{ color: '#52525b' }}>
            已加载全部 {allItems.length} 篇文章
          </p>
        )}
      </div>
    </div>
  );
}

export default RssItemList;
