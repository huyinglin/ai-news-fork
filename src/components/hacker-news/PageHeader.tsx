/**
 * Page Header Component for Hacker News
 * SignalRank Dark Theme - Typography First Design
 */

'use client';

import { motion } from 'framer-motion';
import { Flame } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '~/trpc/react';
import { FetchButton } from './FetchButton';
import { FetchStatus } from './FetchStatus';
import { NewsList } from './NewsList';
import { ProgressPanel } from './ProgressPanel';
import { SearchBar } from './SearchBar';
import { SearchResults } from './SearchResults';

interface SearchFilters {
  keyword: string;
  startDate: string;
  endDate: string;
}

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

export function PageHeader() {
  const [searchFilters, setSearchFilters] = useState<SearchFilters | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  const utils = api.useUtils();

  const activeJobQuery = api.hackerNews.getActiveJob.useQuery(undefined, {
    refetchOnWindowFocus: false,
  });

  const [loadedFromHistory, setLoadedFromHistory] = useState(false);

  useEffect(() => {
    if (activeJobQuery.data?.hasActiveJob && activeJobQuery.data.job && !activeJobId) {
      setActiveJobId(activeJobQuery.data.job.id);
      setLoadedFromHistory(true);
    }
  }, [activeJobQuery.data, activeJobId]);

  const handleSearch = (filters: SearchFilters) => {
    setIsSearching(true);
    setSearchFilters(filters);
    setTimeout(() => setIsSearching(false), 100);
  };

  const handleClearSearch = () => {
    setSearchFilters(null);
  };

  const handleJobStarted = useCallback((jobId: string) => {
    setActiveJobId(jobId);
  }, []);

  const handleJobComplete = useCallback(() => {
    setActiveJobId(null);
    void utils.hackerNews.getLatestJob.invalidate();
    void utils.hackerNews.list.invalidate();
    void utils.hackerNews.stats.invalidate();
  }, [utils]);

  const handleJobCancel = useCallback(() => {
    setActiveJobId(null);
    void utils.hackerNews.getLatestJob.invalidate();
  }, [utils]);

  const isInSearchMode = searchFilters !== null;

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
          style={{ background: 'rgba(249, 115, 22, 0.3)' }}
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
                  background: 'rgba(249, 115, 22, 0.15)',
                  border: '1px solid rgba(249, 115, 22, 0.3)',
                }}
              >
                <Flame className="size-3" style={{ color: '#f97316' }} />
                <span
                  className="text-xs font-medium uppercase tracking-wider"
                  style={{ color: '#f97316' }}
                >
                  Hacker News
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
              <span className="block">热点</span>
              <span className="block" style={{ color: '#f97316' }}>
                新闻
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
              每日精选 Hacker News 热门技术资讯，AI 自动生成中文摘要
            </p>
          </div>

          {/* Action */}
          <FetchButton onJobStarted={handleJobStarted} disabled={!!activeJobId} />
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

      {/* Search Bar */}
      <motion.div variants={itemVariants}>
        <SearchBar onSearch={handleSearch} onClear={handleClearSearch} isSearching={isSearching} />
      </motion.div>

      {/* Content */}
      <motion.div variants={itemVariants}>
        {isInSearchMode ? (
          <SearchResults filters={searchFilters} onClear={handleClearSearch} />
        ) : (
          <NewsList />
        )}
      </motion.div>
    </motion.div>
  );
}
