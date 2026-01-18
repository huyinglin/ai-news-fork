/**
 * Progress Panel Component for Hacker News
 * Thin wrapper around GenericProgressPanel with HN-specific configuration
 */

'use client';

import type { HNProgressEvent, HNProgressEventType } from '~/temporal/interfaces/hackerNews';
import { api } from '~/trpc/react';
import { GenericProgressPanel } from '../shared/progress';
import type { ProgressPanelConfig, ProgressPanelProps } from '../shared/progress/types';

// HN-specific configuration
const HN_CONFIG: ProgressPanelConfig<HNProgressEventType> = {
  accentColor: '#f97316',
  stepOrder: [
    'STARTED',
    'FETCHING_IDS',
    'FETCHING_DETAILS',
    'FETCHING_CONTENT',
    'GENERATING_SUMMARY',
    'RANKING',
    'SAVING',
    'COMPLETED',
  ],
  stepLabels: {
    STARTED: '任务启动',
    FETCHING_IDS: '获取热门文章列表',
    FETCHING_DETAILS: '获取文章详情',
    FETCHING_CONTENT: '抓取文章内容',
    GENERATING_SUMMARY: '生成中文摘要',
    RANKING: 'AI 智能排序',
    SAVING: '保存到数据库',
    COMPLETED: '任务完成',
    FAILED: '任务失败',
    CANCELLED: '任务取消',
  },
  runningTitle: '正在抓取 Hacker News...',
  terminalEvents: ['COMPLETED', 'FAILED', 'CANCELLED'],
};

// Wrapper hook for history query
function useHNHistoryQuery(jobId: string, enabled: boolean) {
  const query = api.hackerNews.getProgressHistory.useQuery(
    { jobId },
    { enabled, refetchOnWindowFocus: false }
  );

  return {
    data: query.data ? { events: query.data.events as HNProgressEvent[] } : null,
    isLoading: query.isLoading,
  };
}

// Wrapper hook for subscription
function useHNSubscription(
  jobId: string,
  lastEventId: string | null,
  callbacks: {
    onStarted: () => void;
    onData: (event: HNProgressEvent) => void;
    onError: (err: unknown) => void;
  }
) {
  api.hackerNews.subscribeProgress.useSubscription(
    { jobId, lastEventId },
    {
      onStarted: callbacks.onStarted,
      onData: (trackedEvent) => {
        callbacks.onData(trackedEvent.data as HNProgressEvent);
      },
      onError: (err) => callbacks.onError(err),
    }
  );
}

// Wrapper hook for cancel mutation
function useHNCancelMutation() {
  const utils = api.useUtils();
  const mutation = api.hackerNews.cancelJob.useMutation({
    onSuccess: () => {
      void utils.hackerNews.getLatestJob.invalidate();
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
    <GenericProgressPanel<HNProgressEvent, HNProgressEventType>
      jobId={jobId}
      config={HN_CONFIG}
      onComplete={onComplete}
      onCancel={onCancel}
      loadHistory={loadHistory}
      useHistoryQuery={useHNHistoryQuery}
      useSubscription={useHNSubscription}
      useCancelMutation={useHNCancelMutation}
      onInvalidate={() => void utils.hackerNews.getLatestJob.invalidate()}
    />
  );
}
