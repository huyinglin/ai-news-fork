/**
 * Progress Panel Component for Twitter
 * Thin wrapper around GenericProgressPanel with Twitter-specific configuration
 */

'use client';

import type { TwitterProgressEvent, TwitterProgressEventType } from '~/temporal/interfaces/twitter';
import { api } from '~/trpc/react';
import { GenericProgressPanel } from '../shared/progress';
import type { ProgressPanelConfig, ProgressPanelProps } from '../shared/progress/types';

// Twitter-specific configuration
const TWITTER_CONFIG: ProgressPanelConfig<TwitterProgressEventType> = {
  accentColor: '#1DA1F2',
  stepOrder: [
    'STARTED',
    'FETCHING_FOLLOWINGS',
    'FETCHING_TWEETS',
    'TRANSLATING',
    'CALCULATING_RANKS',
    'SAVING',
    'COMPLETED',
  ],
  stepLabels: {
    STARTED: '任务启动',
    FETCHING_FOLLOWINGS: '获取关注列表',
    FETCHING_TWEETS: '获取推文',
    TRANSLATING: 'AI 翻译',
    CALCULATING_RANKS: '计算热度排名',
    SAVING: '保存数据',
    COMPLETED: '任务完成',
    FAILED: '任务失败',
    CANCELLED: '任务取消',
  },
  runningTitle: '正在抓取 Twitter...',
  terminalEvents: ['COMPLETED', 'FAILED', 'CANCELLED'],
};

// Wrapper hook for history query
function useTwitterHistoryQuery(jobId: string, enabled: boolean) {
  const query = api.twitter.getProgressHistory.useQuery(
    { jobId },
    { enabled, refetchOnWindowFocus: false }
  );

  return {
    data: query.data ? { events: query.data.events as TwitterProgressEvent[] } : null,
    isLoading: query.isLoading,
  };
}

// Wrapper hook for subscription
function useTwitterSubscription(
  jobId: string,
  lastEventId: string | null,
  callbacks: {
    onStarted: () => void;
    onData: (event: TwitterProgressEvent) => void;
    onError: (err: unknown) => void;
  }
) {
  api.twitter.subscribeProgress.useSubscription(
    { jobId, lastEventId: lastEventId ?? undefined },
    {
      onStarted: callbacks.onStarted,
      onData: (trackedEvent) => {
        callbacks.onData(trackedEvent.data as TwitterProgressEvent);
      },
      onError: (err) => callbacks.onError(err),
    }
  );
}

// Wrapper hook for cancel mutation
function useTwitterCancelMutation() {
  const utils = api.useUtils();
  const mutation = api.twitter.cancelJob.useMutation({
    onSuccess: () => {
      void utils.twitter.getLatestJob.invalidate();
    },
  });

  return {
    mutate: () => mutation.mutate(),
    isPending: mutation.isPending,
  };
}

export function ProgressPanel({
  jobId,
  onComplete,
  onCancel,
  loadHistory = false,
}: ProgressPanelProps) {
  const utils = api.useUtils();

  return (
    <GenericProgressPanel<TwitterProgressEvent, TwitterProgressEventType>
      jobId={jobId}
      config={TWITTER_CONFIG}
      onComplete={onComplete}
      onCancel={onCancel}
      loadHistory={loadHistory}
      useHistoryQuery={useTwitterHistoryQuery}
      useSubscription={useTwitterSubscription}
      useCancelMutation={useTwitterCancelMutation}
      onInvalidate={() => void utils.twitter.getLatestJob.invalidate()}
    />
  );
}
