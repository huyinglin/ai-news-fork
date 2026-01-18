/**
 * News Detail Component for Hacker News
 * SignalRank Dark Theme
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
  MessageSquare,
  Star,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

interface NewsDetailProps {
  news: {
    id: string;
    hnStoryId: number;
    title: string;
    url: string | null;
    content: string | null;
    summary: string | null;
    hnScore: number;
    commentCount: number;
    author: string | null;
    hnPublishedAt: Date;
    fetchedAt: Date;
    hotRank: number | null;
    contentAvailable: boolean;
  };
}

export function NewsDetail({ news }: NewsDetailProps) {
  const [showFullContent, setShowFullContent] = useState(false);

  const timeAgo = formatDistanceToNow(new Date(news.hnPublishedAt), {
    addSuffix: true,
    locale: zhCN,
  });

  const hnUrl = `https://news.ycombinator.com/item?id=${news.hnStoryId}`;

  return (
    <div className="space-y-6">
      <Link
        href="/hacker-news"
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

      <div
        className="rounded-xl p-6"
        style={{
          background: '#111111',
          border: '1px solid #27272a',
        }}
      >
        <div className="mb-6">
          {news.hotRank && news.hotRank <= 10 && (
            <span
              className="mb-3 inline-block rounded-full px-3 py-1 text-xs font-medium"
              style={{
                background: 'rgba(249, 115, 22, 0.15)',
                color: '#f97316',
                border: '1px solid rgba(249, 115, 22, 0.3)',
              }}
            >
              热度 #{news.hotRank}
            </span>
          )}

          <h1 className="mb-4 text-2xl font-semibold tracking-tight" style={{ color: '#fafafa' }}>
            {news.title}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-sm" style={{ color: '#71717a' }}>
            <span className="inline-flex items-center gap-1">
              <User className="size-4" />
              {news.author ?? '匿名'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="size-4" />
              {timeAgo}
            </span>
            <span
              className="inline-flex items-center gap-1 font-medium"
              style={{ color: '#f97316' }}
            >
              <Star className="size-4" />
              {news.hnScore} 分
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="size-4" />
              {news.commentCount} 评论
            </span>
          </div>
        </div>

        {news.summary && (
          <div
            className="mb-6 rounded-lg p-4"
            style={{
              background: 'rgba(249, 115, 22, 0.08)',
              border: '1px solid rgba(249, 115, 22, 0.2)',
            }}
          >
            <h2 className="mb-2 text-sm font-medium" style={{ color: '#f97316' }}>
              AI 摘要
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: '#a1a1aa', lineHeight: 1.7 }}>
              {news.summary}
            </p>
          </div>
        )}

        <div className="mb-6">
          <h2 className="mb-3 text-lg font-medium" style={{ color: '#fafafa' }}>
            原文内容
          </h2>
          {news.contentAvailable && news.content ? (
            <div>
              <div
                className={!showFullContent && news.content.length > 1000 ? 'line-clamp-10' : ''}
                style={{
                  color: '#a1a1aa',
                  lineHeight: 1.8,
                }}
              >
                {news.content}
              </div>
              {news.content.length > 1000 && (
                <button
                  onClick={() => setShowFullContent(!showFullContent)}
                  className="mt-3 inline-flex items-center gap-1 text-sm transition-colors"
                  style={{ color: '#71717a' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = '#f97316';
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
                原文内容不可用
              </p>
              <p className="text-xs" style={{ color: '#52525b' }}>
                请访问原文链接查看完整内容
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-3 pt-6" style={{ borderTop: '1px solid #1a1a1a' }}>
          {news.url && (
            <a
              href={news.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all"
              style={{
                background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                color: '#0a0a0a',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.boxShadow = '0 0 20px rgba(249, 115, 22, 0.3)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = 'none';
              }}
            >
              <ExternalLink className="size-4" />
              访问原文
            </a>
          )}
          <a
            href={hnUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors"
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
            在 HN 上查看
          </a>
        </div>
      </div>

      <p className="text-center text-xs" style={{ color: '#52525b' }}>
        抓取时间: {new Date(news.fetchedAt).toLocaleString('zh-CN')}
      </p>
    </div>
  );
}
