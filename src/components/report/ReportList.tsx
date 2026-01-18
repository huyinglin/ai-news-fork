/**
 * Report List Component
 * SignalRank Dark Theme - Emerald Accent
 */

'use client';

import { motion } from 'framer-motion';
import { FileText, TrendingUp, Zap } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { api } from '~/trpc/react';
import { ReportCard } from './ReportCard';
import { ReportPagination } from './ReportPagination';
import { type ReportFilters, ReportSearchPanel } from './ReportSearchPanel';

interface ReportListProps {
  subscriptionId?: string;
}

const defaultFilters: ReportFilters = {
  search: '',
  dateFrom: undefined,
  dateTo: undefined,
  hasChanges: undefined,
};

// Animation variants
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.1,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.6,
      ease: 'easeOut' as const,
    },
  },
};

const glowVariants = {
  initial: { opacity: 0.5 },
  animate: {
    opacity: [0.5, 1, 0.5],
    transition: {
      duration: 3,
      repeat: Infinity,
      ease: 'easeInOut' as const,
    },
  },
};

export function ReportList({ subscriptionId }: ReportListProps) {
  const [filters, setFilters] = useState<ReportFilters>(defaultFilters);
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const { data, isLoading, isError, error } = api.report.list.useQuery({
    page,
    pageSize,
    search: filters.search || undefined,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    hasChanges: filters.hasChanges,
    subscriptionId,
  });

  const stats = api.report.stats.useQuery();

  const handleFiltersChange = (newFilters: ReportFilters) => {
    setFilters(newFilters);
    setPage(1);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (isLoading) {
    return (
      <div className="space-y-10">
        {/* Header Skeleton */}
        <div className="space-y-4">
          <div className="h-4 w-32 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
          <div className="h-12 w-64 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
          <div className="h-6 w-48 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
        </div>
        {/* Stats Skeleton */}
        {!subscriptionId && (
          <div className="flex gap-4">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="flex-1 animate-pulse rounded-xl p-4"
                style={{ background: '#111111', border: '1px solid #1a1a1a' }}
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg" style={{ background: '#1a1a1a' }} />
                  <div>
                    <div className="mb-1 h-4 w-16 rounded" style={{ background: '#1a1a1a' }} />
                    <div className="h-7 w-12 rounded" style={{ background: '#1a1a1a' }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        {/* Cards Skeleton */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="animate-pulse rounded-xl p-5"
              style={{ background: '#111111', border: '1px solid #1a1a1a' }}
            >
              <div className="mb-3 h-4 w-3/4 rounded" style={{ background: '#1a1a1a' }} />
              <div className="mb-2 h-5 w-full rounded" style={{ background: '#1a1a1a' }} />
              <div className="mb-4 h-4 w-2/3 rounded" style={{ background: '#1a1a1a' }} />
              <div className="h-3 w-1/3 rounded" style={{ background: '#1a1a1a' }} />
            </div>
          ))}
        </div>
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

  const reports = data?.items ?? [];
  const pagination = data?.pagination;

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-10"
    >
      {/* Hero Header */}
      <motion.header variants={itemVariants} className="relative">
        {/* Decorative glow */}
        <motion.div
          variants={glowVariants}
          initial="initial"
          animate="animate"
          className="pointer-events-none absolute -left-20 -top-20 size-40 rounded-full blur-[100px]"
          style={{ background: 'rgba(16, 185, 129, 0.3)' }}
        />

        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-4">
            {/* Eyebrow */}
            <div className="flex items-center gap-2">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.3, type: 'spring' }}
                className="flex items-center gap-2 rounded-full px-3 py-1"
                style={{
                  background: 'rgba(16, 185, 129, 0.15)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                }}
              >
                <FileText className="size-3" style={{ color: '#10b981' }} />
                <span
                  className="text-xs font-medium uppercase tracking-wider"
                  style={{ color: '#10b981' }}
                >
                  Reports
                </span>
              </motion.div>
            </div>

            {/* Main Headline */}
            <h1
              style={{
                fontFamily: 'var(--font-playfair), Georgia, serif',
                color: '#fafafa',
                letterSpacing: '-0.03em',
                fontSize: 'clamp(2.5rem, 5vw, 4rem)',
                lineHeight: 1.1,
                fontWeight: 700,
              }}
            >
              <span className="block">分析</span>
              <span className="block" style={{ color: '#10b981' }}>
                报告
              </span>
            </h1>

            {/* Subtitle */}
            <p
              className="max-w-md text-lg leading-relaxed"
              style={{
                fontFamily: 'var(--font-inter), sans-serif',
                color: '#a1a1aa',
              }}
            >
              查看 AI 生成的仓库分析报告
            </p>
          </div>
        </div>
      </motion.header>

      {/* Divider */}
      <motion.div
        variants={itemVariants}
        className="h-px"
        style={{
          background: 'linear-gradient(90deg, transparent, #27272a, transparent)',
        }}
      />

      {/* Stats Cards */}
      {!subscriptionId && stats.data && (
        <motion.div variants={itemVariants} className="flex gap-4">
          <div
            className="flex flex-1 items-center gap-3 rounded-xl p-4"
            style={{ background: '#111111', border: '1px solid #1a1a1a' }}
          >
            <div className="rounded-lg p-2" style={{ background: 'rgba(16, 185, 129, 0.15)' }}>
              <FileText className="size-5" style={{ color: '#10b981' }} />
            </div>
            <div>
              <p className="text-sm" style={{ color: '#71717a' }}>
                报告总数
              </p>
              <p className="text-2xl font-semibold" style={{ color: '#fafafa' }}>
                {stats.data.total}
              </p>
            </div>
          </div>
          <div
            className="flex flex-1 items-center gap-3 rounded-xl p-4"
            style={{ background: '#111111', border: '1px solid #1a1a1a' }}
          >
            <div className="rounded-lg p-2" style={{ background: 'rgba(16, 185, 129, 0.15)' }}>
              <TrendingUp className="size-5" style={{ color: '#10b981' }} />
            </div>
            <div>
              <p className="text-sm" style={{ color: '#71717a' }}>
                近30天
              </p>
              <p className="text-2xl font-semibold" style={{ color: '#fafafa' }}>
                {stats.data.recent}
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Search Panel */}
      <motion.div variants={itemVariants}>
        <ReportSearchPanel filters={filters} onFiltersChange={handleFiltersChange} />
      </motion.div>

      {/* Reports Grid */}
      <motion.div variants={itemVariants}>
        {reports.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-xl py-16 text-center"
            style={{
              background: '#111111',
              border: '1px solid #27272a',
            }}
          >
            <div
              className="mb-6 flex size-16 items-center justify-center rounded-full"
              style={{ background: '#1a1a1a' }}
            >
              <FileText className="size-8" style={{ color: '#52525b' }} />
            </div>
            <h3 className="mb-2 text-lg font-medium" style={{ color: '#fafafa' }}>
              暂无报告
            </h3>
            <p className="mb-6 text-sm" style={{ color: '#71717a' }}>
              报告会在仓库更新后自动生成
            </p>
            <Link
              href="/subscriptions"
              className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-all"
              style={{
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#fafafa',
                boxShadow: '0 0 20px rgba(16, 185, 129, 0.3)',
              }}
            >
              <Zap className="size-4" />
              管理订阅
            </Link>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {reports.map((report, index) => (
                <motion.div
                  key={report.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 + index * 0.05 }}
                >
                  <ReportCard
                    id={report.id}
                    title={report.title}
                    summary={report.summary ?? ''}
                    repoOwner={report.repoOwner}
                    repoName={report.repoName}
                    repoUrl={report.repoUrl}
                    createdAt={report.createdAt}
                    hasChanges={report.hasChanges}
                  />
                </motion.div>
              ))}
            </div>

            {/* Pagination */}
            {pagination && (
              <div className="pt-6">
                <ReportPagination pagination={pagination} onPageChange={handlePageChange} />
              </div>
            )}
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
