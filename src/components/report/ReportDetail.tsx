/**
 * Report Detail Component
 * SignalRank Dark Theme - Emerald Accent
 */

'use client';

import { ArrowLeft, Calendar, ExternalLink, Loader2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '~/trpc/react';

interface ReportDetailProps {
  id: string;
}

export function ReportDetail({ id }: ReportDetailProps) {
  const router = useRouter();
  const { data: report, isLoading, isError, error } = api.report.getById.useQuery({ id });
  const utils = api.useUtils();

  const deleteReport = api.report.delete.useMutation({
    onSuccess: () => {
      void utils.report.list.invalidate();
      router.push('/github/reports');
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="size-8 animate-spin" style={{ color: '#10b981' }} />
      </div>
    );
  }

  if (isError) {
    return (
      <div
        className="rounded-xl p-6 text-center"
        style={{
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
        }}
      >
        <p style={{ color: '#f87171' }}>加载报告失败: {error.message}</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-xl py-16 text-center"
        style={{
          background: '#111111',
          border: '1px solid #27272a',
        }}
      >
        <p className="mb-4" style={{ color: '#71717a' }}>
          报告未找到
        </p>
        <Link
          href="/github/reports"
          className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-all"
          style={{
            background: 'transparent',
            border: '1px solid #27272a',
            color: '#a1a1aa',
          }}
        >
          <ArrowLeft className="size-4" />
          返回报告列表
        </Link>
      </div>
    );
  }

  const handleDelete = () => {
    if (confirm('确定要删除此报告吗？')) {
      deleteReport.mutate({ id });
    }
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
    <div className="space-y-6">
      {/* Back button */}
      <Link
        href="/github/reports"
        className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition-colors"
        style={{ color: '#71717a' }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = '#1a1a1a';
          e.currentTarget.style.color = '#fafafa';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent';
          e.currentTarget.style.color = '#71717a';
        }}
      >
        <ArrowLeft className="size-4" />
        返回报告列表
      </Link>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold" style={{ color: '#fafafa' }}>
            {report.title}
          </h1>
          <div className="flex items-center gap-4 text-sm" style={{ color: '#71717a' }}>
            <a
              href={report.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 transition-colors"
              style={{ color: '#71717a' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = '#10b981';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = '#71717a';
              }}
            >
              {report.repoOwner}/{report.repoName}
              <ExternalLink className="size-3" />
            </a>
            <span className="flex items-center gap-1">
              <Calendar className="size-3.5" />
              {formatDate(report.createdAt)}
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/subscriptions/${report.subscriptionId}`}
            className="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
            style={{
              background: 'transparent',
              border: '1px solid #27272a',
              color: '#a1a1aa',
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
            查看订阅
          </Link>
          <button
            onClick={handleDelete}
            disabled={deleteReport.isPending}
            className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              background: 'transparent',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: '#ef4444',
            }}
            onMouseEnter={(e) => {
              if (!deleteReport.isPending) {
                e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)';
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            {deleteReport.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Trash2 className="size-4" />
            )}
            {deleteReport.isPending ? '删除中...' : '删除'}
          </button>
        </div>
      </div>

      {/* Summary Card */}
      <div
        className="rounded-xl p-6"
        style={{
          background: '#111111',
          border: '1px solid #1a1a1a',
        }}
      >
        <h2 className="mb-4 text-lg font-semibold" style={{ color: '#fafafa' }}>
          摘要
        </h2>
        <p style={{ color: '#a1a1aa' }}>{report.summary}</p>
        <div className="mt-4 flex items-center gap-4 text-sm" style={{ color: '#71717a' }}>
          <span>
            周期: {formatDate(report.periodStart)} - {formatDate(report.periodEnd)}
          </span>
          {report.hasChanges ? (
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
      </div>

      {/* Full Report Content */}
      <div
        className="rounded-xl p-6"
        style={{
          background: '#111111',
          border: '1px solid #1a1a1a',
        }}
      >
        <h2 className="mb-4 text-lg font-semibold" style={{ color: '#fafafa' }}>
          完整报告
        </h2>
        <div className="prose-dark">
          <MarkdownContent content={report.content} />
        </div>
      </div>
    </div>
  );
}

/**
 * Simple Markdown renderer with dark theme
 */
function MarkdownContent({ content }: { content: string }) {
  const html = content
    // Headers
    .replace(
      /^### (.+)$/gm,
      '<h3 class="text-lg font-semibold mt-4 mb-2" style="color: #fafafa">$1</h3>'
    )
    .replace(
      /^## (.+)$/gm,
      '<h2 class="text-xl font-semibold mt-6 mb-3" style="color: #fafafa">$1</h2>'
    )
    .replace(
      /^# (.+)$/gm,
      '<h1 class="text-2xl font-bold mt-6 mb-4" style="color: #fafafa">$1</h1>'
    )
    // Bold and italic
    .replace(/\*\*(.+?)\*\*/g, '<strong style="color: #fafafa">$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // Code blocks
    .replace(
      /```(\w+)?\n([\s\S]*?)```/g,
      '<pre class="p-3 rounded-lg overflow-x-auto my-3" style="background: #0a0a0a; border: 1px solid #27272a"><code style="color: #a1a1aa">$2</code></pre>'
    )
    .replace(
      /`([^`]+)`/g,
      '<code class="px-1 rounded text-sm" style="background: #1a1a1a; color: #10b981">$1</code>'
    )
    // Lists
    .replace(/^- (.+)$/gm, '<li class="ml-4" style="color: #a1a1aa">$1</li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li class="ml-4" style="color: #a1a1aa">$2</li>')
    // Links
    .replace(
      /\[([^\]]+)\]\(([^)]+)\)/g,
      '<a href="$2" class="hover:underline" style="color: #10b981" target="_blank" rel="noopener noreferrer">$1</a>'
    )
    // Paragraphs
    .replace(/^(?!<[h1-6li]|<pre|<code)(.+)$/gm, '<p class="my-2" style="color: #a1a1aa">$1</p>')
    // Clean up empty paragraphs
    .replace(/<p class="my-2" style="color: #a1a1aa"><\/p>/g, '')
    // Wrap consecutive li elements in ul
    .replace(/(<li[^>]*>.*<\/li>\n?)+/g, '<ul class="list-disc my-3">$&</ul>');

  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
