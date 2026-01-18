/**
 * Fetch Button Component
 * SignalRank Dark Theme - Glowing Button
 */

'use client';

import { motion } from 'framer-motion';
import { Loader2, Zap } from 'lucide-react';

import { api } from '~/trpc/react';

interface FetchButtonProps {
  onJobStarted?: (jobId: string) => void;
  disabled?: boolean;
}

export function FetchButton({ onJobStarted, disabled }: FetchButtonProps) {
  const utils = api.useUtils();
  const latestJob = api.arxiv.getLatestJob.useQuery();
  const triggerFetch = api.arxiv.triggerFetch.useMutation({
    onSuccess: (result) => {
      void utils.arxiv.getLatestJob.invalidate();
      void utils.arxiv.list.invalidate();
      void utils.arxiv.stats.invalidate();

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
      triggerFetch.mutate();
    }
  };

  return (
    <motion.button
      onClick={handleClick}
      disabled={isDisabled}
      whileHover={!isDisabled ? { scale: 1.02 } : {}}
      whileTap={!isDisabled ? { scale: 0.98 } : {}}
      className="relative overflow-hidden rounded-xl px-6 py-3 font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50"
      style={{
        background: isDisabled ? '#27272a' : '#00ff88',
        color: isDisabled ? '#71717a' : '#0a0a0a',
        fontFamily: 'var(--font-inter), sans-serif',
        boxShadow: isDisabled ? 'none' : '0 0 30px rgba(0, 255, 136, 0.4)',
      }}
      data-testid="start-fetch-btn"
    >
      {/* Glow animation */}
      {!isDisabled && (
        <motion.div
          className="pointer-events-none absolute inset-0"
          animate={{
            background: [
              'radial-gradient(circle at 20% 50%, rgba(255,255,255,0.3), transparent 50%)',
              'radial-gradient(circle at 80% 50%, rgba(255,255,255,0.3), transparent 50%)',
              'radial-gradient(circle at 20% 50%, rgba(255,255,255,0.3), transparent 50%)',
            ],
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: 'linear',
          }}
        />
      )}

      <span className="relative flex items-center gap-2">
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
            <Zap className="size-4" />
            立即获取
          </>
        )}
      </span>
    </motion.button>
  );
}
