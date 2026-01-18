/**
 * GitHub Page Header with Tab Navigation
 * SignalRank Dark Theme
 */

'use client';

import { FileText, TrendingUp } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { api } from '~/trpc/react';

interface Tab {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  hoverBg: string;
}

const tabs: Tab[] = [
  {
    id: 'reports',
    label: '分析报告',
    href: '/github/reports',
    icon: FileText,
    color: '#10b981',
    hoverBg: 'rgba(16, 185, 129, 0.15)',
  },
  {
    id: 'trending',
    label: '热门趋势',
    href: '/github/trending',
    icon: TrendingUp,
    color: '#a855f7',
    hoverBg: 'rgba(168, 85, 247, 0.15)',
  },
];

export function GitHubPageHeader() {
  const pathname = usePathname();
  const reportStats = api.report.stats.useQuery();
  const trendingStats = api.trending.stats.useQuery();

  // Determine active tab based on pathname
  const getActiveTab = () => {
    if (pathname.startsWith('/github/trending')) return 'trending';
    return 'reports';
  };

  const activeTab = getActiveTab();

  const getTabCount = (tabId: string): number | null => {
    if (tabId === 'reports') {
      return reportStats.data?.total ?? null;
    }
    if (tabId === 'trending') {
      return trendingStats.data?.totalRepos ?? null;
    }
    return null;
  };

  return (
    <div className="mb-8 space-y-6">
      {/* Title */}
      <div>
        <h1
          className="font-playfair text-3xl font-bold tracking-tight"
          style={{ color: '#fafafa' }}
        >
          GitHub 项目
        </h1>
        <p className="mt-2 text-sm" style={{ color: '#71717a' }}>
          探索订阅仓库动态与热门项目
        </p>
      </div>

      {/* Tab Navigation */}
      <div
        className="inline-flex rounded-lg p-1"
        style={{
          background: '#111111',
          border: '1px solid #1a1a1a',
        }}
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const count = getTabCount(tab.id);
          const Icon = tab.icon;

          return (
            <Link
              key={tab.id}
              href={tab.href}
              className="relative flex items-center gap-2 rounded-md px-4 py-2.5 text-sm font-medium transition-all"
              style={{
                color: isActive ? tab.color : '#71717a',
                background: isActive ? tab.hoverBg : 'transparent',
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)';
                  e.currentTarget.style.color = '#a1a1aa';
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = '#71717a';
                }
              }}
            >
              <Icon className="size-4" />
              <span>{tab.label}</span>
              {count !== null && (
                <span
                  className="rounded-full px-2 py-0.5 text-xs"
                  style={{
                    background: isActive ? `${tab.color}20` : '#1a1a1a',
                    color: isActive ? tab.color : '#52525b',
                  }}
                >
                  {count}
                </span>
              )}
              {/* Active indicator line */}
              {isActive && (
                <div
                  className="absolute bottom-0 left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-full"
                  style={{ background: tab.color }}
                />
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
