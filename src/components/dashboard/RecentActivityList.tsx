/**
 * RecentActivityList Component
 *
 * Displays recent dashboard activities from Temporal workflows
 * with navigation to corresponding content pages.
 */

'use client';

import { motion } from 'framer-motion';
import {
  Activity,
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Newspaper,
  Rss,
  TrendingUp,
  Twitter,
  XCircle,
  Youtube,
} from 'lucide-react';
import Link from 'next/link';
import { api } from '~/trpc/react';

// Activity type configuration
const ACTIVITY_CONFIG = {
  HN_FETCH: {
    icon: Newspaper,
    color: '#f97316',
    label: '热点新闻',
    path: '/hacker-news',
  },
  ARXIV_FETCH: {
    icon: BookOpen,
    color: '#00ff88',
    label: '论文',
    path: '/arxiv',
  },
  TRENDING_FETCH: {
    icon: TrendingUp,
    color: '#a855f7',
    label: 'Trending',
    path: '/trending',
  },
  RSS_SYNC: {
    icon: Rss,
    color: '#3b82f6',
    label: 'RSS',
    path: '/rss',
  },
  YOUTUBE_PROCESS: {
    icon: Youtube,
    color: '#ef4444',
    label: 'YouTube',
    path: '/youtube',
  },
  TWITTER_FETCH: {
    icon: Twitter,
    color: '#1DA1F2',
    label: 'Twitter',
    path: '/twitter',
  },
  GITHUB_UPDATE: {
    icon: Activity,
    color: '#06b6d4',
    label: 'GitHub',
    path: '/subscriptions',
  },
  REPORT_GENERATE: {
    icon: Activity,
    color: '#06b6d4',
    label: '报告',
    path: '/reports',
  },
} as const;

type ActivityType = keyof typeof ACTIVITY_CONFIG;

// Format relative time in Chinese
function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return '刚刚';
  if (diffMin < 60) return `${diffMin} 分钟前`;
  if (diffHour < 24) return `${diffHour} 小时前`;
  if (diffDay < 7) return `${diffDay} 天前`;

  return date.toLocaleDateString('zh-CN', {
    month: 'short',
    day: 'numeric',
  });
}

// Get navigation URL based on activity
function getNavigationUrl(activity: {
  type: ActivityType;
  contentType?: string | null;
  contentId?: string | null;
}): string {
  const config = ACTIVITY_CONFIG[activity.type];

  // Single content: navigate to detail page
  if (activity.contentId && activity.contentType) {
    return `/${activity.contentType}/${activity.contentId}`;
  }

  // Multiple contents or no specific content: navigate to list page
  return config.path;
}

// Status icon component
function StatusIcon({ status }: { status: string }) {
  if (status === 'SUCCESS') {
    return <CheckCircle2 className="size-3.5" style={{ color: '#22c55e' }} />;
  }
  if (status === 'FAILED') {
    return <XCircle className="size-3.5" style={{ color: '#ef4444' }} />;
  }
  return <AlertCircle className="size-3.5" style={{ color: '#eab308' }} />;
}

// Animation variants
const listVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, x: -10 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.3 },
  },
};

export function RecentActivityList() {
  const { data, isLoading, error } = api.dashboard.getRecentActivities.useQuery(
    { limit: 10 },
    { refetchInterval: 30000 } // Refresh every 30 seconds
  );

  // Loading state
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <div
          className="mb-4 flex size-16 items-center justify-center rounded-full"
          style={{ background: '#1a1a1a' }}
        >
          <Clock className="size-8 animate-pulse" style={{ color: '#52525b' }} />
        </div>
        <p style={{ color: '#71717a' }}>加载中...</p>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <div
          className="mb-4 flex size-16 items-center justify-center rounded-full"
          style={{ background: '#1a1a1a' }}
        >
          <XCircle className="size-8" style={{ color: '#ef4444' }} />
        </div>
        <p style={{ color: '#ef4444' }}>加载失败</p>
        <p className="mt-1 text-sm" style={{ color: '#52525b' }}>
          {error.message}
        </p>
      </div>
    );
  }

  // Empty state
  if (!data?.activities || data.activities.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <div
          className="mb-4 flex size-16 items-center justify-center rounded-full"
          style={{ background: '#1a1a1a' }}
        >
          <Activity className="size-8" style={{ color: '#52525b' }} />
        </div>
        <p style={{ color: '#71717a' }}>暂无活动记录</p>
        <p className="mt-1 text-sm" style={{ color: '#52525b' }}>
          开始订阅一些 GitHub 仓库来获取更新通知吧
        </p>
      </div>
    );
  }

  return (
    <motion.div
      variants={listVariants}
      initial="hidden"
      animate="visible"
      className="divide-y"
      style={{ borderColor: '#1a1a1a' }}
    >
      {data.activities.map((activity, index) => {
        const config = ACTIVITY_CONFIG[activity.type as ActivityType] ?? {
          icon: Activity,
          color: '#71717a',
          label: '活动',
          path: '/',
        };
        const IconComponent = config.icon;
        const navUrl = getNavigationUrl({
          type: activity.type as ActivityType,
          contentType: activity.contentType,
          contentId: activity.contentId,
        });

        return (
          <motion.div
            key={`${activity.id}-${index}`}
            variants={itemVariants}
            style={{ borderColor: '#1a1a1a' }}
          >
            <Link
              href={navUrl}
              className="group flex cursor-pointer items-center gap-4 px-5 py-4 transition-colors duration-200"
              style={{ background: 'transparent' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = '#151515';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
            >
              {/* Icon */}
              <div
                className="flex size-10 shrink-0 items-center justify-center rounded-lg"
                style={{
                  background: `${config.color}20`,
                  border: `1px solid ${config.color}40`,
                }}
              >
                <IconComponent className="size-5" style={{ color: config.color }} />
              </div>

              {/* Content */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className="text-xs font-medium uppercase tracking-wider"
                    style={{ color: config.color }}
                  >
                    {config.label}
                  </span>
                  <StatusIcon status={activity.status} />
                </div>
                <h4 className="mt-0.5 truncate font-medium" style={{ color: '#fafafa' }}>
                  {activity.title}
                </h4>
                {activity.summary && (
                  <p className="mt-0.5 line-clamp-1 text-sm" style={{ color: '#71717a' }}>
                    {activity.summary}
                  </p>
                )}
              </div>

              {/* Meta info */}
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-xs" style={{ color: '#52525b' }}>
                  {formatRelativeTime(new Date(activity.completedAt))}
                </span>
                {activity.itemCount > 0 && (
                  <span
                    className="rounded-full px-2 py-0.5 text-xs font-medium"
                    style={{
                      background: `${config.color}20`,
                      color: config.color,
                    }}
                  >
                    {activity.itemCount} 条
                  </span>
                )}
              </div>

              {/* Arrow */}
              <ChevronRight
                className="size-4 shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
                style={{ color: '#52525b' }}
              />
            </Link>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
