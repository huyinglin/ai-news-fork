/**
 * Trending Progress Panel Component
 * Thin wrapper around GenericProgressPanel with Trending-specific configuration
 */

'use client';

import type {
  TrendingProgressEvent,
  TrendingProgressEventType,
} from '~/temporal/interfaces/trending';
import { api } from '~/trpc/react';
import type { ProgressPanelConfig, ProgressPanelProps } from '../shared/progress';
import { GenericProgressPanel } from '../shared/progress';

// Trending-specific step order
const STEP_ORDER: TrendingProgressEventType[] = [
  'STARTED',
  'FETCHING_REPOS',
  'FETCHING_DEVELOPERS',
  'GENERATING_INTRO',
  'FETCHING_LANGUAGES',
  'SAVING',
  'COMPLETED',
];

// Trending-specific step labels (Chinese)
const STEP_LABELS: Record<TrendingProgressEventType, string> = {
  STARTED: '任务启动',
  FETCHING_REPOS: '获取热门仓库',
  FETCHING_DEVELOPERS: '获取热门开发者',
  GENERATING_INTRO: '生成中文介绍',
  FETCHING_LANGUAGES: '获取语言统计',
  SAVING: '保存数据',
  COMPLETED: '任务完成',
  FAILED: '任务失败',
  CANCELLED: '任务取消',
};

// Trending-specific configuration
const TRENDING_CONFIG: ProgressPanelConfig<TrendingProgressEventType> = {
  accentColor: '#a855f7', // Purple/violet
  stepOrder: STEP_ORDER,
  stepLabels: STEP_LABELS,
  runningTitle: '正在获取 GitHub Trending...',
  terminalEvents: ['COMPLETED', 'FAILED', 'CANCELLED'],
  warningTimeoutSeconds: 10 * 60, // 10 minutes
};

/**
 * Hook wrapper for history query
 */
function useHistoryQuery(jobId: string, enabled: boolean) {
  const query = api.trending.getProgressHistory.useQuery(
    { jobId },
    { enabled, refetchOnWindowFocus: false }
  );
  return {
    data: query.data ? { events: query.data.events as TrendingProgressEvent[] } : null,
    isLoading: query.isLoading,
  };
}

/**
 * Hook wrapper for cancel mutation
 */
function useCancelMutation() {
  const utils = api.useUtils();
  const mutation = api.trending.cancelJob.useMutation({
    onSuccess: () => {
      void utils.trending.getLatestJob.invalidate();
    },
  });
  return {
    mutate: () => mutation.mutate(),
    isPending: mutation.isPending,
  };
}

/**
 * ProgressPanel for Trending feature
 * Uses GenericProgressPanel with Trending-specific configuration
 */
export function ProgressPanel({
  jobId,
  onComplete,
  onCancel,
  loadHistory = false,
}: ProgressPanelProps) {
  const utils = api.useUtils();

  // Subscription hook wrapper
  const useSubscription = (
    subscriptionJobId: string,
    lastEventId: string | null,
    callbacks: {
      onStarted: () => void;
      onData: (event: TrendingProgressEvent) => void;
      onError: (err: unknown) => void;
    }
  ) => {
    api.trending.subscribeProgress.useSubscription(
      { jobId: subscriptionJobId, lastEventId },
      {
        onStarted: callbacks.onStarted,
        onData: (trackedEvent) => {
          callbacks.onData(trackedEvent.data as TrendingProgressEvent);
        },
        onError: (err) => callbacks.onError(err),
      }
    );
  };

  return (
    <GenericProgressPanel<TrendingProgressEvent, TrendingProgressEventType>
      jobId={jobId}
      config={TRENDING_CONFIG}
      onComplete={onComplete}
      onCancel={onCancel}
      loadHistory={loadHistory}
      useHistoryQuery={useHistoryQuery}
      useSubscription={useSubscription}
      useCancelMutation={useCancelMutation}
      onInvalidate={() => void utils.trending.getLatestJob.invalidate()}
    />
  );
}
