/**
 * Search Results Component for Twitter
 * SignalRank Dark Theme
 */

'use client';

import { Loader2, X } from 'lucide-react';

import { api } from '~/trpc/react';
import { TweetCard } from './TweetCard';

interface SearchFilters {
  keyword: string;
  username: string;
  startDate: string;
  endDate: string;
}

interface SearchResultsProps {
  filters: SearchFilters;
  onClear: () => void;
}

export function SearchResults({ filters, onClear }: SearchResultsProps) {
  const { data, isLoading, isError, error, refetch } = api.twitter.search.useQuery({
    keyword: filters.keyword || undefined,
    username: filters.username || undefined,
    startDate: filters.startDate ? new Date(filters.startDate).toISOString() : undefined,
    endDate: filters.endDate ? new Date(filters.endDate).toISOString() : undefined,
    page: 1,
    pageSize: 50,
  });

  // Build filter description
  const filterParts: string[] = [];
  if (filters.keyword) filterParts.push(`关键词: "${filters.keyword}"`);
  if (filters.username) filterParts.push(`用户: @${filters.username}`);
  if (filters.startDate) filterParts.push(`从: ${filters.startDate}`);
  if (filters.endDate) filterParts.push(`到: ${filters.endDate}`);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Loader2 className="size-8 animate-spin" style={{ color: '#1DA1F2' }} />
        <p className="mt-3 text-sm" style={{ color: '#71717a' }}>
          搜索中...
        </p>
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
          搜索失败: {error.message}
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

  return (
    <div className="space-y-6">
      {/* Search header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold" style={{ color: '#fafafa' }}>
            搜索结果
          </h2>
          <p className="text-sm" style={{ color: '#71717a' }}>
            {filterParts.join(' • ')} • 找到 {data?.total ?? 0} 条推文
          </p>
        </div>
        <button
          onClick={onClear}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition-all"
          style={{
            background: 'transparent',
            border: '1px solid #27272a',
            color: '#71717a',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#1a1a1a';
            e.currentTarget.style.color = '#fafafa';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = '#71717a';
          }}
        >
          <X className="size-3.5" />
          清除搜索
        </button>
      </div>

      {/* Results */}
      {data?.items && data.items.length > 0 ? (
        <div className="space-y-3">
          {data.items.map((item, index) => (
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
      ) : (
        <div
          className="rounded-xl p-8 text-center"
          style={{
            background: '#111111',
            border: '1px solid #1a1a1a',
          }}
        >
          <p style={{ color: '#71717a' }}>没有找到匹配的推文</p>
        </div>
      )}
    </div>
  );
}
