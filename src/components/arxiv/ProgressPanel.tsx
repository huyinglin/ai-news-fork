/**
 * Progress Panel Component for arXiv
 * Thin wrapper around GenericProgressPanel with arXiv-specific configuration
 */

'use client';

import type { ArxivProgressEvent, ArxivProgressEventType } from '~/temporal/interfaces/arxiv';
import { api } from '~/trpc/react';
import { GenericProgressPanel } from '../shared/progress';
import type { ProgressPanelConfig, ProgressPanelProps } from '../shared/progress/types';

// arXiv-specific configuration
const ARXIV_CONFIG: ProgressPanelConfig<ArxivProgressEventType> = {
  accentColor: '#00ff88',
  stepOrder: ['STARTED', 'FETCHING_LIST', 'GENERATING_SUMMARY', 'RANKING', 'SAVING', 'COMPLETED'],
  stepLabels: {
    STARTED: '任务启动',
    FETCHING_LIST: '获取论文列表',
    FETCHING_DETAILS: '获取论文详情',
    GENERATING_SUMMARY: '生成中文摘要和结论',
    RANKING: 'AI 热度排序',
    SAVING: '保存到数据库',
    COMPLETED: '任务完成',
    FAILED: '任务失败',
    CANCELLED: '任务取消',
  },
  runningTitle: '正在抓取 arXiv 论文...',
  terminalEvents: ['COMPLETED', 'FAILED', 'CANCELLED'],
};

// Wrapper hook for history query
function useArxivHistoryQuery(jobId: string, enabled: boolean) {
  const query = api.arxiv.getProgressHistory.useQuery(
    { jobId },
    { enabled, refetchOnWindowFocus: false }
  );

  return {
    data: query.data ? { events: query.data.events as ArxivProgressEvent[] } : null,
    isLoading: query.isLoading,
  };
}

// Wrapper hook for subscription
function useArxivSubscription(
  jobId: string,
  lastEventId: string | null,
  callbacks: {
    onStarted: () => void;
    onData: (event: ArxivProgressEvent) => void;
    onError: (err: unknown) => void;
  }
) {
  api.arxiv.subscribeProgress.useSubscription(
    { jobId, lastEventId },
    {
      onStarted: callbacks.onStarted,
      onData: (trackedEvent) => {
        callbacks.onData(trackedEvent.data as ArxivProgressEvent);
      },
      onError: (err) => callbacks.onError(err),
    }
  );
}

// Wrapper hook for cancel mutation
function useArxivCancelMutation() {
  const utils = api.useUtils();
  const mutation = api.arxiv.cancelJob.useMutation({
    onSuccess: () => {
      void utils.arxiv.getLatestJob.invalidate();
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
    <GenericProgressPanel<ArxivProgressEvent, ArxivProgressEventType>
      jobId={jobId}
      config={ARXIV_CONFIG}
      onComplete={onComplete}
      onCancel={onCancel}
      loadHistory={loadHistory}
      useHistoryQuery={useArxivHistoryQuery}
      useSubscription={useArxivSubscription}
      useCancelMutation={useArxivCancelMutation}
      onInvalidate={() => void utils.arxiv.getLatestJob.invalidate()}
    />
  );
}
