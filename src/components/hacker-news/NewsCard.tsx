/**
 * News Card Component for Hacker News
 * SignalRank Dark Theme - Reading Optimized
 */

'use client';

import { ArrowUpRight, Clock, MessageSquare, ThumbsUp } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { memo } from 'react';

interface NewsCardProps {
  id: string;
  hnStoryId: number;
  title: string;
  url: string | null;
  summary: string | null;
  hnScore: number;
  commentCount: number;
  author: string | null;
  hnPublishedAt: Date;
  hotRank: number;
  contentAvailable: boolean;
}

function NewsCardComponent({
  id,
  title,
  url,
  summary,
  hnScore,
  commentCount,
  author,
  hnPublishedAt,
}: NewsCardProps) {
  const router = useRouter();
  const hostname = url ? new URL(url).hostname.replace('www.', '') : null;

  const handleCardClick = () => {
    router.push(`/hacker-news/${id}`);
  };

  const handleExternalClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  return (
    <article
      onClick={handleCardClick}
      className="group cursor-pointer rounded-xl p-5 transition-all duration-300"
      style={{
        background: '#111111',
        border: '1px solid #1a1a1a',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = '#151515';
        e.currentTarget.style.borderColor = 'rgba(249, 115, 22, 0.3)';
        e.currentTarget.style.boxShadow = '0 4px 20px rgba(0, 0, 0, 0.3)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = '#111111';
        e.currentTarget.style.borderColor = '#1a1a1a';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      <div className="space-y-3">
        {/* Title Row */}
        <div className="flex items-start justify-between gap-3">
          <h3
            className="text-base font-semibold leading-snug transition-colors"
            style={{ color: '#fafafa' }}
          >
            {title}
          </h3>
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleExternalClick}
              className="shrink-0 rounded-lg p-1.5 opacity-0 transition-all group-hover:opacity-100"
              style={{ color: '#71717a' }}
              title="访问原文"
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(249, 115, 22, 0.15)';
                e.currentTarget.style.color = '#f97316';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = '#71717a';
              }}
            >
              <ArrowUpRight className="size-4" />
            </a>
          )}
        </div>

        {/* Source */}
        {hostname && (
          <p className="text-sm" style={{ color: '#52525b' }}>
            {hostname}
          </p>
        )}

        {/* Summary - Optimized for reading */}
        {summary && (
          <p
            className="text-sm leading-relaxed"
            style={{
              color: '#a1a1aa',
              lineHeight: 1.7,
            }}
          >
            {summary}
          </p>
        )}

        {/* Meta */}
        <div className="flex items-center gap-4 pt-2 text-sm" style={{ color: '#71717a' }}>
          <span className="inline-flex items-center gap-1.5">
            <ThumbsUp className="size-3.5" style={{ color: '#f97316' }} />
            <span className="font-medium" style={{ color: '#f97316' }}>
              {hnScore}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MessageSquare className="size-3.5" />
            <span>{commentCount}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5" />
            <span>{formatTimeAgo(new Date(hnPublishedAt))}</span>
          </span>
          {author && (
            <span className="hidden sm:inline" style={{ color: '#52525b' }}>
              by {author}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

function formatTimeAgo(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 60) {
    return `${diffMins}分钟前`;
  } else if (diffHours < 24) {
    return `${diffHours}小时前`;
  } else if (diffDays < 7) {
    return `${diffDays}天前`;
  } else {
    return date.toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
    });
  }
}

export const NewsCard = memo(NewsCardComponent);
export default NewsCard;
