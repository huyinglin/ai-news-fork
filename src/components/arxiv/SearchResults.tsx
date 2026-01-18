/**
 * Search Results Component
 * Minimalist design with shadcn/ui
 */

'use client';

import { Button } from 'antd';
import { Loader2, X } from 'lucide-react';
import { api } from '~/trpc/react';
import { PaperCard } from './PaperCard';

interface SearchFilters {
  keyword: string;
  category: string;
  startDate: string;
  endDate: string;
}

interface SearchResultsProps {
  filters: SearchFilters;
  onClear: () => void;
}

export function SearchResults({ filters, onClear }: SearchResultsProps) {
  const { data, isLoading, isError, error, refetch } = api.arxiv.search.useQuery(
    {
      keyword: filters.keyword || undefined,
      category: filters.category || undefined,
      startDate: filters.startDate ? new Date(filters.startDate).toISOString() : undefined,
      endDate: filters.endDate ? new Date(filters.endDate).toISOString() : undefined,
      page: 1,
      pageSize: 20,
    },
    {
      enabled: !!(filters.keyword || filters.category || filters.startDate || filters.endDate),
    }
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
        <span className="ml-2 text-muted-foreground">搜索中...</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-2 rounded-lg border border-destructive/50 bg-destructive/10 p-4">
        <p className="text-sm text-destructive">搜索失败: {error.message}</p>
        <Button type="default" size="small" onClick={() => refetch()}>
          重试
        </Button>
      </div>
    );
  }

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-4">
      {/* Search header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>
            找到 <span className="font-medium text-foreground">{total}</span> 篇论文
          </span>
          {filters.keyword && (
            <span className="rounded bg-secondary px-2 py-0.5">关键词: {filters.keyword}</span>
          )}
          {filters.category && (
            <span className="rounded bg-secondary px-2 py-0.5">分类: {filters.category}</span>
          )}
        </div>
        <Button type="text" size="small" onClick={onClear}>
          <X className="mr-1 size-4" />
          清除筛选
        </Button>
      </div>

      {/* Results */}
      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border/60 py-12">
          <p className="text-muted-foreground">没有找到匹配的论文</p>
          <Button type="link" onClick={onClear} className="mt-2">
            清除筛选条件
          </Button>
        </div>
      ) : (
        <div className="space-y-1">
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
            />
          ))}
        </div>
      )}
    </div>
  );
}
