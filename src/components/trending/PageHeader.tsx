/**
 * Trending Page Header Component
 * SignalRank Dark Theme - Typography First Design
 */

'use client';

import { motion } from 'framer-motion';
import { Flame } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '~/trpc/react';
import { type DateRange, DateRangeSelector } from './DateRangeSelector';
import { DeveloperList } from './DeveloperList';
import { FetchButton } from './FetchButton';
import { FetchStatus } from './FetchStatus';
import { ProgressPanel } from './ProgressPanel';
import { RepoList } from './RepoList';

type TabValue = 'repos' | 'developers';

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

interface PageHeaderProps {
  hideHeroHeader?: boolean;
}

export function PageHeader({ hideHeroHeader = false }: PageHeaderProps) {
  const [dateRange, setDateRange] = useState<DateRange>('DAILY');
  const [activeTab, setActiveTab] = useState<TabValue>('repos');
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [loadedFromHistory, setLoadedFromHistory] = useState(false);

  const utils = api.useUtils();

  const activeJobQuery = api.trending.getActiveJob.useQuery(undefined, {
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (activeJobQuery.data?.hasActiveJob && activeJobQuery.data.job && !activeJobId) {
      setActiveJobId(activeJobQuery.data.job.id);
      setLoadedFromHistory(true);
    }
  }, [activeJobQuery.data, activeJobId]);

  const handleJobStarted = useCallback((jobId: string) => {
    setActiveJobId(jobId);
    setLoadedFromHistory(false);
  }, []);

  const handleJobComplete = useCallback(() => {
    setActiveJobId(null);
    void utils.trending.getLatestJob.invalidate();
    void utils.trending.listRepos.invalidate();
    void utils.trending.listDevelopers.invalidate();
    void utils.trending.stats.invalidate();
  }, [utils]);

  const handleJobCancel = useCallback(() => {
    setActiveJobId(null);
    void utils.trending.getLatestJob.invalidate();
  }, [utils]);

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-10"
    >
      {/* Hero Header - Can be hidden when used with GitHubPageHeader */}
      {!hideHeroHeader && (
        <>
          <motion.header variants={itemVariants} className="relative">
            {/* Decorative glow */}
            <motion.div
              variants={glowVariants}
              initial="initial"
              animate="animate"
              className="pointer-events-none absolute -left-20 -top-20 size-40 rounded-full blur-[100px]"
              style={{ background: 'rgba(168, 85, 247, 0.3)' }}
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
                      background: 'rgba(168, 85, 247, 0.15)',
                      border: '1px solid rgba(168, 85, 247, 0.3)',
                    }}
                  >
                    <Flame className="size-3" style={{ color: '#a855f7' }} />
                    <span
                      className="text-xs font-medium uppercase tracking-wider"
                      style={{ color: '#a855f7' }}
                    >
                      GitHub Trending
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
                  }}
                >
                  <span className="block">热门</span>
                  <span className="block" style={{ color: '#a855f7' }}>
                    项目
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
                  探索 GitHub 上最热门的仓库和开发者，AI 自动生成中文介绍
                </p>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-4">
                <DateRangeSelector
                  value={dateRange}
                  onChange={setDateRange}
                  disabled={!!activeJobId}
                />
                <FetchButton
                  dateRange={dateRange}
                  onJobStarted={handleJobStarted}
                  disabled={!!activeJobId}
                />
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
        </>
      )}

      {/* Compact Actions Bar - Shown when hero header is hidden */}
      {hideHeroHeader && (
        <motion.div variants={itemVariants} className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="size-4" style={{ color: '#a855f7' }} />
            <span className="text-sm" style={{ color: '#a1a1aa' }}>
              探索 GitHub 上最热门的仓库和开发者
            </span>
          </div>
          <div className="flex items-center gap-4">
            <DateRangeSelector value={dateRange} onChange={setDateRange} disabled={!!activeJobId} />
            <FetchButton
              dateRange={dateRange}
              onJobStarted={handleJobStarted}
              disabled={!!activeJobId}
            />
          </div>
        </motion.div>
      )}

      {/* Progress Panel */}
      {activeJobId && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
        >
          <ProgressPanel
            jobId={activeJobId}
            onComplete={handleJobComplete}
            onCancel={handleJobCancel}
            loadHistory={loadedFromHistory}
          />
        </motion.div>
      )}

      {/* Fetch Status */}
      {!activeJobId && (
        <motion.div variants={itemVariants}>
          <FetchStatus />
        </motion.div>
      )}

      {/* Tab Selector */}
      <motion.div
        variants={itemVariants}
        className="flex items-center gap-1 rounded-xl p-1"
        style={{ background: '#111111' }}
      >
        <button
          onClick={() => setActiveTab('repos')}
          className="rounded-lg px-6 py-2.5 text-sm font-medium transition-all"
          style={{
            background: activeTab === 'repos' ? 'rgba(168, 85, 247, 0.15)' : 'transparent',
            border:
              activeTab === 'repos' ? '1px solid rgba(168, 85, 247, 0.3)' : '1px solid transparent',
            color: activeTab === 'repos' ? '#a855f7' : '#71717a',
          }}
        >
          仓库
        </button>
        <button
          onClick={() => setActiveTab('developers')}
          className="rounded-lg px-6 py-2.5 text-sm font-medium transition-all"
          style={{
            background: activeTab === 'developers' ? 'rgba(168, 85, 247, 0.15)' : 'transparent',
            border:
              activeTab === 'developers'
                ? '1px solid rgba(168, 85, 247, 0.3)'
                : '1px solid transparent',
            color: activeTab === 'developers' ? '#a855f7' : '#71717a',
          }}
        >
          开发者
        </button>
      </motion.div>

      {/* Content */}
      <motion.div variants={itemVariants}>
        {activeTab === 'repos' ? (
          <RepoList dateRange={dateRange} />
        ) : (
          <DeveloperList dateRange={dateRange} />
        )}
      </motion.div>
    </motion.div>
  );
}
