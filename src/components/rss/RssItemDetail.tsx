/**
 * RSS Item Detail Component
 * Feature: RSS Feed Detail Page
 */

'use client';

import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Rss,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

interface RssItemDetailProps {
  item: {
    id: string;
    title: string;
    titleCn: string | null;
    link: string;
    description: string | null;
    descriptionCn: string | null;
    content: string | null;
    contentCn: string | null;
    summaryCn: string | null;
    author: string | null;
    categories: string[];
    pubDate: Date | null;
    fetchedAt: Date;
    feed: {
      feedTitle: string | null;
      source: {
        id: string;
        name: string;
        iconUrl: string | null;
      } | null;
    };
  };
}

export function RssItemDetail({ item }: RssItemDetailProps) {
  const [showFullContent, setShowFullContent] = useState(false);

  const timeAgo = item.pubDate
    ? formatDistanceToNow(new Date(item.pubDate), {
        addSuffix: true,
        locale: zhCN,
      })
    : null;

  const displayTitle = item.titleCn || item.title;
  const feedName = item.feed.source?.name ?? item.feed.feedTitle ?? 'RSS';
  const hostname = item.link ? new URL(item.link).hostname.replace('www.', '') : null;

  // Use Chinese content if available, otherwise use original
  const displayContent = item.contentCn || item.content;
  const displayDescription = item.descriptionCn || item.description;
  const hasContent = !!displayContent || !!displayDescription;

  return (
    <div className="space-y-6">
      {/* Back Link */}
      <Link
        href="/rss"
        className="inline-flex items-center gap-2 text-sm transition-colors"
        style={{ color: '#71717a' }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.color = '#fafafa';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.color = '#71717a';
        }}
      >
        <ArrowLeft className="size-4" />
        返回列表
      </Link>

      {/* Main Card */}
      <div
        className="rounded-xl p-6"
        style={{
          background: '#111111',
          border: '1px solid #27272a',
        }}
      >
        {/* Header */}
        <div className="mb-6">
          {/* Feed Badge & Categories */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
              style={{
                background: 'rgba(245, 158, 11, 0.15)',
                color: '#f59e0b',
                border: '1px solid rgba(245, 158, 11, 0.3)',
              }}
            >
              <Rss className="size-3" />
              {feedName}
            </span>
            {item.categories.slice(0, 3).map((cat) => (
              <span
                key={cat}
                className="rounded-full px-2.5 py-1 text-xs"
                style={{ background: '#1a1a1a', color: '#71717a' }}
              >
                {cat}
              </span>
            ))}
          </div>

          {/* Title */}
          <h1 className="mb-3 text-2xl font-semibold tracking-tight" style={{ color: '#fafafa' }}>
            {displayTitle}
          </h1>

          {/* Original title if translated */}
          {item.titleCn && item.titleCn !== item.title && (
            <p className="mb-4 text-base" style={{ color: '#52525b' }}>
              {item.title}
            </p>
          )}

          {/* Meta Info */}
          <div className="flex flex-wrap items-center gap-4 text-sm" style={{ color: '#71717a' }}>
            {item.author && (
              <span className="inline-flex items-center gap-1">
                <User className="size-4" />
                {item.author}
              </span>
            )}
            {timeAgo && (
              <span className="inline-flex items-center gap-1">
                <Clock className="size-4" />
                {timeAgo}
              </span>
            )}
            {hostname && (
              <span className="inline-flex items-center gap-1" style={{ color: '#f59e0b' }}>
                {hostname}
              </span>
            )}
          </div>
        </div>

        {/* AI Summary */}
        {item.summaryCn && (
          <div
            className="mb-6 rounded-lg p-4"
            style={{
              background: 'rgba(245, 158, 11, 0.08)',
              border: '1px solid rgba(245, 158, 11, 0.2)',
            }}
          >
            <h2 className="mb-2 text-sm font-medium" style={{ color: '#f59e0b' }}>
              AI 摘要
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: '#a1a1aa', lineHeight: 1.7 }}>
              {item.summaryCn}
            </p>
          </div>
        )}

        {/* Content */}
        <div className="mb-6">
          <h2 className="mb-3 text-lg font-medium" style={{ color: '#fafafa' }}>
            {item.contentCn || item.content ? '文章内容' : '文章描述'}
          </h2>
          {hasContent ? (
            <div>
              <div
                className={
                  !showFullContent && (displayContent || displayDescription || '').length > 1000
                    ? 'line-clamp-10'
                    : ''
                }
                style={{
                  color: '#a1a1aa',
                  lineHeight: 1.8,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {displayContent || displayDescription}
              </div>
              {(displayContent || displayDescription || '').length > 1000 && (
                <button
                  onClick={() => setShowFullContent(!showFullContent)}
                  className="mt-3 inline-flex items-center gap-1 text-sm transition-colors"
                  style={{ color: '#71717a' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = '#f59e0b';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = '#71717a';
                  }}
                >
                  {showFullContent ? (
                    <>
                      <ChevronUp className="size-4" />
                      收起内容
                    </>
                  ) : (
                    <>
                      <ChevronDown className="size-4" />
                      展开全文
                    </>
                  )}
                </button>
              )}
            </div>
          ) : (
            <div
              className="flex flex-col items-center justify-center rounded-lg py-8 text-center"
              style={{ background: '#0a0a0a' }}
            >
              <AlertTriangle className="mb-2 size-8" style={{ color: '#52525b' }} />
              <p className="text-sm" style={{ color: '#71717a' }}>
                文章内容不可用
              </p>
              <p className="text-xs" style={{ color: '#52525b' }}>
                请访问原文链接查看完整内容
              </p>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-3 pt-6" style={{ borderTop: '1px solid #1a1a1a' }}>
          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all"
            style={{
              background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
              color: '#0a0a0a',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.boxShadow = '0 0 20px rgba(245, 158, 11, 0.3)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            <ExternalLink className="size-4" />
            访问原文
          </a>
        </div>
      </div>

      {/* Fetch Info */}
      <p className="text-center text-xs" style={{ color: '#52525b' }}>
        抓取时间: {new Date(item.fetchedAt).toLocaleString('zh-CN')}
      </p>
    </div>
  );
}

export default RssItemDetail;
