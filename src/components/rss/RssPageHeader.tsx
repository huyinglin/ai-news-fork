/**
 * RSS Page Header Component
 * Feature: RSS Feed List Page
 */

'use client';

import { motion } from 'framer-motion';
import { Clock, FileText, RefreshCw, Rss } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { api } from '~/trpc/react';
import { RssFeedFilter } from './RssFeedFilter';
import { RssItemList } from './RssItemList';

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

function formatTimeAgo(date: Date | null): string {
  if (!date) return '从未';
  const now = new Date();
  const diffMs = now.getTime() - new Date(date).getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

  if (diffMins < 1) return '刚刚';
  if (diffMins < 60) return `${diffMins}分钟前`;
  if (diffHours < 24) return `${diffHours}小时前`;
  return new Date(date).toLocaleDateString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RssPageHeader() {
  const [selectedFeedId, setSelectedFeedId] = useState<string | null>(null);

  const { data: stats } = api.rssFeed.getStats.useQuery();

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
          style={{ background: 'rgba(245, 158, 11, 0.3)' }}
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
                  background: 'rgba(245, 158, 11, 0.15)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                }}
              >
                <Rss className="size-3" style={{ color: '#f59e0b' }} />
                <span
                  className="text-xs font-medium uppercase tracking-wider"
                  style={{ color: '#f59e0b' }}
                >
                  RSS Feed
                </span>
              </motion.div>
            </div>

            {/* Main Headline */}
            <h1
              className="sr-headline sr-headline-xl"
              style={{
                fontFamily: 'var(--font-playfair), Georgia, serif',
                color: '#fafafa',
                letterSpacing: '-0.03em',
                fontSize: 'clamp(2.5rem, 5vw, 4rem)',
                lineHeight: 1.1,
                fontWeight: 700,
              }}
            >
              <span className="block">RSS</span>
              <span className="block" style={{ color: '#f59e0b' }}>
                订阅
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
              聚合你关注的 RSS 源，AI 自动翻译和生成中文摘要
            </p>
          </div>

          {/* Action Button */}
          <Link
            href="/subscriptions?type=RSS_FEED"
            className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-medium transition-all"
            style={{
              background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
              color: '#fff',
              boxShadow: '0 4px 14px rgba(245, 158, 11, 0.3)',
            }}
          >
            <RefreshCw className="size-4" />
            管理订阅源
          </Link>
        </div>
      </motion.header>

      {/* Stats Bar */}
      <motion.div variants={itemVariants}>
        <div
          className="flex flex-wrap items-center gap-6 rounded-xl p-4"
          style={{ background: '#111111', border: '1px solid #1a1a1a' }}
        >
          <div className="flex items-center gap-2">
            <Rss className="size-4" style={{ color: '#f59e0b' }} />
            <span style={{ color: '#71717a' }}>订阅源:</span>
            <span className="font-medium" style={{ color: '#fafafa' }}>
              {stats?.totalFeeds ?? 0}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <FileText className="size-4" style={{ color: '#f59e0b' }} />
            <span style={{ color: '#71717a' }}>总文章:</span>
            <span className="font-medium" style={{ color: '#fafafa' }}>
              {stats?.totalItems ?? 0}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span style={{ color: '#71717a' }}>今日新增:</span>
            <span className="font-medium" style={{ color: '#22c55e' }}>
              +{stats?.todayItems ?? 0}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="size-4" style={{ color: '#71717a' }} />
            <span style={{ color: '#71717a' }}>上次同步:</span>
            <span style={{ color: '#a1a1aa' }}>{formatTimeAgo(stats?.lastFetchedAt ?? null)}</span>
          </div>
        </div>
      </motion.div>

      {/* Divider */}
      <motion.div
        variants={itemVariants}
        className="h-px"
        style={{
          background: 'linear-gradient(90deg, transparent, #27272a, transparent)',
        }}
      />

      {/* Feed Filter */}
      <motion.div variants={itemVariants}>
        <RssFeedFilter selectedFeedId={selectedFeedId} onSelectFeed={setSelectedFeedId} />
      </motion.div>

      {/* Content List */}
      <motion.div variants={itemVariants}>
        <RssItemList feedId={selectedFeedId} />
      </motion.div>
    </motion.div>
  );
}

export default RssPageHeader;
