/**
 * Search Results Component for Hacker News
 * SignalRank Dark Theme
 */

'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';

import { api } from '~/trpc/react';
import { NewsCard } from './NewsCard';

interface SearchFilters {
  keyword: string;
  startDate: string;
  endDate: string;
}

interface SearchResultsProps {
  filters: SearchFilters;
  onClear: () => void;
}

export function SearchResults({ filters, onClear }: SearchResultsProps) {
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const searchQuery = api.hackerNews.search.useQuery({
    keyword: filters.keyword || undefined,
    startDate: filters.startDate ? new Date(filters.startDate).toISOString() : undefined,
    endDate: filters.endDate
      ? new Date(new Date(filters.endDate).setHours(23, 59, 59, 999)).toISOString()
      : undefined,
    page,
    pageSize,
  });

  const { data, isLoading, error } = searchQuery;

  if (isLoading && page === 1) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="h-5 w-32 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
          <div className="h-8 w-20 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
        </div>
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="animate-pulse rounded-xl p-6 space-y-3"
            style={{ background: '#111111', border: '1px solid #1a1a1a' }}
          >
            <div className="h-5 w-3/4 rounded" style={{ background: '#1a1a1a' }} />
            <div className="h-4 w-full rounded" style={{ background: '#1a1a1a' }} />
            <div className="h-4 w-2/3 rounded" style={{ background: '#1a1a1a' }} />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="rounded-xl p-6 text-center"
        style={{
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
        }}
      >
        <p style={{ color: '#f87171' }}>搜索失败: {error.message}</p>
        <button
          onClick={onClear}
          className="mt-4 rounded-lg px-4 py-2 text-sm font-medium transition-colors"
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
          返回列表
        </button>
      </div>
    );
  }

  if (!data || data.items.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-xl py-12"
        style={{
          background: '#111111',
          border: '1px solid #27272a',
        }}
      >
        <div
          className="mb-4 flex size-12 items-center justify-center rounded-full"
          style={{ background: '#1a1a1a' }}
        >
          <Search className="size-6" style={{ color: '#52525b' }} />
        </div>
        <h3 className="mb-2 text-lg font-medium" style={{ color: '#fafafa' }}>
          未找到相关新闻
        </h3>
        <p className="mb-4 text-sm" style={{ color: '#71717a' }}>
          尝试使用其他关键词或调整日期范围
        </p>
        <button
          onClick={onClear}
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
          返回列表
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm" style={{ color: '#71717a' }}>
          找到{' '}
          <span className="font-medium" style={{ color: '#fafafa' }}>
            {data.total}
          </span>{' '}
          条结果
          {filters.keyword && (
            <span className="ml-2">
              关键词:{' '}
              <span className="font-medium" style={{ color: '#f97316' }}>
                {filters.keyword}
              </span>
            </span>
          )}
        </p>
        <button
          onClick={onClear}
          className="rounded-lg px-3 py-1.5 text-sm transition-colors"
          style={{ color: '#71717a' }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#1a1a1a';
            e.currentTarget.style.color = '#a1a1aa';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = '#71717a';
          }}
        >
          返回列表
        </button>
      </div>

      <div className="space-y-3">
        {data.items.map((item, index) => (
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
            hotRank={item.hotRank ?? 0}
            contentAvailable={item.contentAvailable}
          />
        ))}
      </div>

      {data.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-4">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1 || isLoading}
            className="rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              background: 'transparent',
              color: '#a1a1aa',
              border: '1px solid #27272a',
            }}
            onMouseEnter={(e) => {
              if (page !== 1 && !isLoading) {
                e.currentTarget.style.background = '#1a1a1a';
                e.currentTarget.style.color = '#fafafa';
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = '#a1a1aa';
            }}
          >
            上一页
          </button>
          <span className="px-4 text-sm" style={{ color: '#71717a' }}>
            {page} / {data.totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
            disabled={page >= data.totalPages || isLoading}
            className="rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              background: 'transparent',
              color: '#a1a1aa',
              border: '1px solid #27272a',
            }}
            onMouseEnter={(e) => {
              if (page < data.totalPages && !isLoading) {
                e.currentTarget.style.background = '#1a1a1a';
                e.currentTarget.style.color = '#fafafa';
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = '#a1a1aa';
            }}
          >
            下一页
          </button>
        </div>
      )}
    </div>
  );
}
