/**
 * Paper Detail Component
 * SignalRank Dark Theme - arXiv Papers
 */

'use client';

import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  FileText,
  Sparkles,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

interface PaperDetailProps {
  paper: {
    id: string;
    arxivId: string;
    title: string;
    titleCn: string | null;
    authors: string[];
    abstract: string;
    abstractCn: string | null;
    conclusions: string | null;
    categories: string[];
    pdfUrl: string;
    arxivUrl: string;
    publishedAt: Date;
    fetchedAt: Date;
    hotRank: number;
  };
}

// arXiv accent color
const ACCENT = '#00ff88';

export function PaperDetail({ paper }: PaperDetailProps) {
  const [showFullAbstract, setShowFullAbstract] = useState(false);
  const displayTitle = paper.titleCn ?? paper.title;

  const timeAgo = formatDistanceToNow(new Date(paper.publishedAt), {
    addSuffix: true,
    locale: zhCN,
  });

  return (
    <div className="space-y-6">
      {/* Back button */}
      <Link
        href="/arxiv"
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
          {/* Rank Badge */}
          {paper.hotRank <= 20 && (
            <span
              className="mb-3 inline-block rounded-full px-3 py-1 text-xs font-medium"
              style={{
                background: `${ACCENT}15`,
                color: ACCENT,
                border: `1px solid ${ACCENT}30`,
              }}
            >
              排名 #{paper.hotRank}
            </span>
          )}

          {/* Title */}
          <h1
            className="mb-3 text-2xl font-semibold leading-tight tracking-tight"
            style={{ color: '#fafafa' }}
          >
            {displayTitle}
          </h1>

          {/* English title if Chinese is shown */}
          {paper.titleCn && (
            <p className="mb-4 text-sm leading-relaxed" style={{ color: '#71717a' }}>
              {paper.title}
            </p>
          )}

          {/* Meta info */}
          <div className="flex flex-wrap items-center gap-4 text-sm" style={{ color: '#71717a' }}>
            <span className="font-mono" style={{ color: ACCENT }}>
              {paper.arxivId}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="size-4" />
              {timeAgo}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="size-4" />
              {paper.authors.length} 位作者
            </span>
          </div>
        </div>

        {/* Categories */}
        <div className="mb-6 flex flex-wrap gap-2">
          {paper.categories.map((cat) => (
            <span
              key={cat}
              className="rounded-md px-2.5 py-1 text-xs font-medium"
              style={{
                background: '#1a1a1a',
                color: '#a1a1aa',
                border: '1px solid #27272a',
              }}
            >
              {cat}
            </span>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-3">
          <a
            href={paper.pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all"
            style={{
              background: `linear-gradient(135deg, ${ACCENT} 0%, #00cc6a 100%)`,
              color: '#0a0a0a',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.boxShadow = `0 0 20px ${ACCENT}50`;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            <FileText className="size-4" />
            查看 PDF
          </a>
          <a
            href={paper.arxivUrl}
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
            <ArrowUpRight className="size-4" />
            arXiv 页面
          </a>
        </div>
      </div>

      {/* Authors Card */}
      <div
        className="rounded-xl p-6"
        style={{
          background: '#111111',
          border: '1px solid #27272a',
        }}
      >
        <h2 className="mb-4 text-lg font-medium" style={{ color: '#fafafa' }}>
          作者
        </h2>
        <div className="flex flex-wrap gap-2">
          {paper.authors.map((author, index) => (
            <span
              key={index}
              className="rounded-full px-3 py-1.5 text-sm"
              style={{
                background: '#1a1a1a',
                color: '#a1a1aa',
                border: '1px solid #27272a',
              }}
            >
              {author}
            </span>
          ))}
        </div>
      </div>

      {/* Conclusions Card (if available) */}
      {paper.conclusions && (
        <div
          className="rounded-xl p-6"
          style={{
            background: '#111111',
            border: '1px solid #27272a',
          }}
        >
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="size-5" style={{ color: ACCENT }} />
            <h2 className="text-lg font-medium" style={{ color: '#fafafa' }}>
              重要结论
            </h2>
          </div>
          <div
            className="rounded-lg p-4"
            style={{
              background: `${ACCENT}08`,
              border: `1px solid ${ACCENT}20`,
            }}
          >
            <ul className="space-y-2">
              {paper.conclusions
                .split('\n')
                .filter(Boolean)
                .map((line, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-sm leading-relaxed"
                    style={{ color: '#a1a1aa' }}
                  >
                    <span
                      className="mt-1.5 size-1.5 shrink-0 rounded-full"
                      style={{ background: ACCENT }}
                    />
                    {line.replace(/^\d+\.\s*/, '')}
                  </li>
                ))}
            </ul>
          </div>
        </div>
      )}

      {/* Abstract Card */}
      <div
        className="rounded-xl p-6"
        style={{
          background: '#111111',
          border: '1px solid #27272a',
        }}
      >
        <h2 className="mb-4 text-lg font-medium" style={{ color: '#fafafa' }}>
          摘要
        </h2>

        {/* Chinese Abstract */}
        {paper.abstractCn && (
          <div className="mb-6">
            <p
              className="mb-2 text-xs font-medium uppercase tracking-wider"
              style={{ color: ACCENT }}
            >
              中文
            </p>
            <p className="leading-relaxed" style={{ color: '#e4e4e7', lineHeight: 1.8 }}>
              {paper.abstractCn}
            </p>
          </div>
        )}

        {/* English Abstract */}
        <div>
          <p
            className="mb-2 text-xs font-medium uppercase tracking-wider"
            style={{ color: '#52525b' }}
          >
            原文
          </p>
          <div>
            <p
              className={!showFullAbstract && paper.abstract.length > 800 ? 'line-clamp-6' : ''}
              style={{ color: '#71717a', lineHeight: 1.8 }}
            >
              {paper.abstract}
            </p>
            {paper.abstract.length > 800 && (
              <button
                onClick={() => setShowFullAbstract(!showFullAbstract)}
                className="mt-3 inline-flex cursor-pointer items-center gap-1 text-sm transition-colors"
                style={{ color: '#52525b' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.color = ACCENT;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.color = '#52525b';
                }}
              >
                {showFullAbstract ? (
                  <>
                    <ChevronUp className="size-4" />
                    收起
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
        </div>
      </div>

      {/* Fetch info */}
      <p className="text-center text-xs" style={{ color: '#52525b' }}>
        数据获取于{' '}
        {new Date(paper.fetchedAt).toLocaleString('zh-CN', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })}
      </p>
    </div>
  );
}
