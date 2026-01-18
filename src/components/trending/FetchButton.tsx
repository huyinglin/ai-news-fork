/**
 * Trending Fetch Button Component
 * SignalRank Dark Theme - Glowing CTA
 */

'use client';

import { motion } from 'framer-motion';
import { Loader2, RefreshCw } from 'lucide-react';

import { api } from '~/trpc/react';
import type { DateRange } from './DateRangeSelector';

interface FetchButtonProps {
  dateRange: DateRange;
  onJobStarted?: (jobId: string) => void;
  disabled?: boolean;
}

export function FetchButton({ dateRange, onJobStarted, disabled }: FetchButtonProps) {
  const utils = api.useUtils();
  const latestJob = api.trending.getLatestJob.useQuery();
  const triggerFetch = api.trending.triggerFetch.useMutation({
    onSuccess: (result) => {
      void utils.trending.getLatestJob.invalidate();
      void utils.trending.listRepos.invalidate();
      void utils.trending.listDevelopers.invalidate();
      void utils.trending.stats.invalidate();

      if (result.success && result.jobId) {
        onJobStarted?.(result.jobId);
      } else if (result.alreadyRunning && result.jobId) {
        onJobStarted?.(result.jobId);
      }
    },
  });

  const isJobRunning = latestJob.data?.status === 'IN_PROGRESS';
  const isLoading = triggerFetch.isPending || latestJob.isLoading;
  const isDisabled = disabled || isJobRunning || isLoading;

  const handleClick = () => {
    if (!isDisabled) {
      triggerFetch.mutate({ dateRange });
    }
  };

  return (
    <motion.button
      onClick={handleClick}
      disabled={isDisabled}
      whileHover={!isDisabled ? { scale: 1.02 } : undefined}
      whileTap={!isDisabled ? { scale: 0.98 } : undefined}
      className="group relative overflow-hidden rounded-xl px-6 py-3 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50"
      style={{
        background: isDisabled ? '#27272a' : 'linear-gradient(135deg, #a855f7 0%, #9333ea 100%)',
        color: isDisabled ? '#71717a' : '#fafafa',
        boxShadow: isDisabled
          ? 'none'
          : '0 0 20px rgba(168, 85, 247, 0.3), 0 4px 16px rgba(0, 0, 0, 0.3)',
      }}
      data-testid="start-fetch-btn"
    >
      {/* Shine effect */}
      {!isDisabled && (
        <div
          className="absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
          style={{
            background:
              'linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.2), transparent)',
            transform: 'translateX(-100%)',
            animation: 'shine 2s infinite',
          }}
        />
      )}

      <span className="relative inline-flex items-center gap-2">
        {isLoading ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            处理中...
          </>
        ) : isJobRunning || disabled ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            抓取中...
          </>
        ) : (
          <>
            <RefreshCw className="size-4" />
            立即获取
          </>
        )}
      </span>

      <style jsx>{`
        @keyframes shine {
          0% {
            transform: translateX(-100%);
          }
          50%,
          100% {
            transform: translateX(100%);
          }
        }
      `}</style>
    </motion.button>
  );
}
