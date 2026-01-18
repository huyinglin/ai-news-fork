/**
 * Report Card Component
 * SignalRank Dark Theme - Emerald Accent
 */

'use client';

import { Clock, ExternalLink, GitBranch } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface ReportCardProps {
  id: string;
  title: string;
  summary: string;
  repoOwner: string;
  repoName: string;
  repoUrl: string;
  createdAt: Date;
  hasChanges: boolean;
}

export function ReportCard({
  id,
  title,
  summary,
  repoOwner,
  repoName,
  repoUrl,
  createdAt,
  hasChanges,
}: ReportCardProps) {
  const router = useRouter();

  const handleCardClick = () => {
    router.push(`/github/reports/${id}`);
  };

  const handleRepoClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.open(repoUrl, '_blank', 'noopener,noreferrer');
  };

  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div
      className="group cursor-pointer rounded-xl p-5 transition-all duration-300"
      style={{
        background: '#111111',
        border: '1px solid #1a1a1a',
      }}
      onClick={handleCardClick}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = '#151515';
        e.currentTarget.style.borderColor = 'rgba(16, 185, 129, 0.3)';
        e.currentTarget.style.boxShadow = '0 4px 20px rgba(0, 0, 0, 0.3)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = '#111111';
        e.currentTarget.style.borderColor = '#1a1a1a';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {/* Header: Repo name + Status badge */}
      <div className="mb-3 flex items-center justify-between">
        <button
          onClick={handleRepoClick}
          className="flex items-center gap-1.5 text-sm transition-colors"
          style={{ color: '#71717a' }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = '#10b981';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = '#71717a';
          }}
        >
          <GitBranch className="size-3.5" />
          <span>
            {repoOwner}/{repoName}
          </span>
          <ExternalLink className="size-3 opacity-0 transition-opacity group-hover:opacity-100" />
        </button>
        {hasChanges ? (
          <span
            className="rounded-full px-2 py-0.5 text-xs font-medium"
            style={{
              background: 'rgba(16, 185, 129, 0.15)',
              color: '#10b981',
              border: '1px solid rgba(16, 185, 129, 0.3)',
            }}
          >
            有变更
          </span>
        ) : (
          <span
            className="rounded-full px-2 py-0.5 text-xs font-medium"
            style={{
              background: 'rgba(113, 113, 122, 0.15)',
              color: '#71717a',
              border: '1px solid rgba(113, 113, 122, 0.3)',
            }}
          >
            无变更
          </span>
        )}
      </div>

      {/* Title */}
      <h3
        className="mb-2 line-clamp-2 text-base font-semibold transition-colors"
        style={{ color: '#fafafa' }}
      >
        {title}
      </h3>

      {/* Summary */}
      <p className="mb-3 line-clamp-2 text-sm" style={{ color: '#71717a' }}>
        {summary || '暂无摘要'}
      </p>

      {/* Footer: Time */}
      <div className="flex items-center gap-1.5 text-xs" style={{ color: '#52525b' }}>
        <Clock className="size-3.5" />
        <span>{formatDate(createdAt)}</span>
      </div>
    </div>
  );
}
