/**
 * RSS Item Card Component
 * Feature: RSS Feed List Page
 */

'use client';

import { ArrowUpRight, Clock, Rss, User } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { memo } from 'react';

interface RssItemCardProps {
  id: string;
  title: string;
  titleCn: string | null;
  link: string;
  summaryCn: string | null;
  pubDate: Date | null;
  author: string | null;
  categories: string[];
  feedName: string;
  feedIconUrl: string | null;
}

function RssItemCardComponent({
  id,
  title,
  titleCn,
  link,
  summaryCn,
  pubDate,
  author,
  categories,
  feedName,
}: RssItemCardProps) {
  const router = useRouter();
  const hostname = link ? new URL(link).hostname.replace('www.', '') : null;
  const displayTitle = titleCn || title;

  const handleCardClick = () => {
    router.push(`/rss/${id}`);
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
        e.currentTarget.style.borderColor = 'rgba(245, 158, 11, 0.3)';
        e.currentTarget.style.boxShadow = '0 4px 20px rgba(0, 0, 0, 0.3)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = '#111111';
        e.currentTarget.style.borderColor = '#1a1a1a';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      <div className="space-y-3">
        {/* Feed Source Badge */}
        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs"
            style={{
              background: 'rgba(245, 158, 11, 0.1)',
              color: '#f59e0b',
            }}
          >
            <Rss className="size-3" />
            {feedName}
          </span>
          {categories.slice(0, 2).map((cat) => (
            <span
              key={cat}
              className="rounded-full px-2 py-0.5 text-xs"
              style={{ background: '#1a1a1a', color: '#71717a' }}
            >
              {cat}
            </span>
          ))}
        </div>

        {/* Title Row */}
        <div className="flex items-start justify-between gap-3">
          <h3
            className="text-base font-semibold leading-snug transition-colors"
            style={{ color: '#fafafa' }}
          >
            {displayTitle}
          </h3>
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 rounded-lg p-1.5 opacity-0 transition-all group-hover:opacity-100"
            style={{ color: '#71717a' }}
            title="访问原文"
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(245, 158, 11, 0.15)';
              e.currentTarget.style.color = '#f59e0b';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = '#71717a';
            }}
          >
            <ArrowUpRight className="size-4" />
          </a>
        </div>

        {/* Original title if different */}
        {titleCn && titleCn !== title && (
          <p className="text-sm" style={{ color: '#52525b' }}>
            {title}
          </p>
        )}

        {/* Source hostname */}
        {hostname && (
          <p className="text-sm" style={{ color: '#52525b' }}>
            {hostname}
          </p>
        )}

        {/* Summary */}
        {summaryCn && (
          <p
            className="text-sm leading-relaxed"
            style={{
              color: '#a1a1aa',
              lineHeight: 1.7,
            }}
          >
            {summaryCn}
          </p>
        )}

        {/* Meta */}
        <div className="flex items-center gap-4 pt-2 text-sm" style={{ color: '#71717a' }}>
          {pubDate && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5" style={{ color: '#f59e0b' }} />
              <span>{formatTimeAgo(new Date(pubDate))}</span>
            </span>
          )}
          {author && (
            <span className="inline-flex items-center gap-1.5">
              <User className="size-3.5" />
              <span>{author}</span>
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

  if (diffMins < 1) return '刚刚';
  if (diffMins < 60) return `${diffMins}分钟前`;
  if (diffHours < 24) return `${diffHours}小时前`;
  if (diffDays < 7) return `${diffDays}天前`;
  return date.toLocaleDateString('zh-CN', {
    month: 'short',
    day: 'numeric',
  });
}

export const RssItemCard = memo(RssItemCardComponent);
export default RssItemCard;
