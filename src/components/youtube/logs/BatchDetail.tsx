/**
 * BatchDetail Component
 * Feature: 009-youtube-analysis
 *
 * Displays batch processing statistics and progress
 */

'use client';

import { Progress } from 'antd';
import { Activity, CheckCircle, DollarSign, Timer, XCircle, Zap } from 'lucide-react';
import { cn } from '~/lib/utils';
import type { RouterOutputs } from '~/trpc/react';

// Extract ProcessingBatch type from tRPC router outputs
type SyncLog = RouterOutputs['youtube']['getSyncLogs']['logs'][number];
type ProcessingBatch = NonNullable<SyncLog['processingBatch']>;

interface BatchDetailProps {
  batch: ProcessingBatch;
}

// Static status color mappings (module level for better performance)
const statusColors: Record<string, string> = {
  RUNNING: 'text-blue-400',
  COMPLETED: 'text-green-400',
  PAUSED: 'text-amber-400',
  CANCELLED: 'text-zinc-400',
  TIMEOUT: 'text-red-400',
  BUDGET_EXCEEDED: 'text-orange-400',
};

// Static status text mappings (module level for better performance)
const statusText: Record<string, string> = {
  RUNNING: '处理中',
  COMPLETED: '已完成',
  PAUSED: '已暂停',
  CANCELLED: '已取消',
  TIMEOUT: '超时',
  BUDGET_EXCEEDED: '预算超限',
};

/**
 * Format large numbers with K/M suffix
 */
function formatNumber(num: number): string {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return num.toLocaleString();
}

export function BatchDetail({ batch }: BatchDetailProps) {
  const processedVideos = batch.completedVideos + batch.failedVideos;
  const progressPercent =
    batch.totalVideos > 0 ? Math.round((processedVideos / batch.totalVideos) * 100) : 0;
  const totalTokens = batch.totalInputTokens + batch.totalOutputTokens;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium text-zinc-400">批处理详情</h4>
        <span className={cn('text-sm font-medium', statusColors[batch.status] ?? 'text-zinc-400')}>
          {statusText[batch.status] ?? batch.status}
        </span>
      </div>

      {/* Progress Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-zinc-400">处理进度</span>
          <span className="text-zinc-300">
            {processedVideos} / {batch.totalVideos} 视频 ({progressPercent}%)
          </span>
        </div>
        <Progress percent={progressPercent} size="small" showInfo={false} />
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Success Count */}
        <div className="flex items-center gap-2 p-3 rounded-lg bg-zinc-800/50">
          <CheckCircle className="h-5 w-5 text-green-500" />
          <div>
            <div className="text-lg font-semibold text-green-400">{batch.completedVideos}</div>
            <div className="text-xs text-zinc-500">成功</div>
          </div>
        </div>

        {/* Failed Count */}
        <div className="flex items-center gap-2 p-3 rounded-lg bg-zinc-800/50">
          <XCircle className="h-5 w-5 text-red-500" />
          <div>
            <div className="text-lg font-semibold text-red-400">{batch.failedVideos}</div>
            <div className="text-xs text-zinc-500">失败</div>
          </div>
        </div>

        {/* Peak Concurrency */}
        <div className="flex items-center gap-2 p-3 rounded-lg bg-zinc-800/50">
          <Zap className="h-5 w-5 text-amber-500" />
          <div>
            <div className="text-lg font-semibold text-amber-400">{batch.peakConcurrency}</div>
            <div className="text-xs text-zinc-500">峰值并发</div>
          </div>
        </div>

        {/* Cost */}
        <div className="flex items-center gap-2 p-3 rounded-lg bg-zinc-800/50">
          <DollarSign className="h-5 w-5 text-emerald-500" />
          <div>
            <div className="text-lg font-semibold text-emerald-400">
              ¥{batch.totalCost.toFixed(4)}
            </div>
            <div className="text-xs text-zinc-500">总成本</div>
          </div>
        </div>
      </div>

      {/* Token Usage */}
      <div className="p-3 rounded-lg bg-zinc-800/50">
        <div className="flex items-center gap-2 mb-2">
          <Timer className="h-4 w-4 text-zinc-400" />
          <span className="text-sm font-medium text-zinc-400">Token 使用量</span>
        </div>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <div className="text-zinc-300 font-medium">{formatNumber(totalTokens)}</div>
            <div className="text-xs text-zinc-500">总计</div>
          </div>
          <div>
            <div className="text-blue-400 font-medium">{formatNumber(batch.totalInputTokens)}</div>
            <div className="text-xs text-zinc-500">输入</div>
          </div>
          <div>
            <div className="text-purple-400 font-medium">
              {formatNumber(batch.totalOutputTokens)}
            </div>
            <div className="text-xs text-zinc-500">输出</div>
          </div>
        </div>
      </div>

      {/* Rate Limit Hits Warning */}
      {batch.rateLimitHits > 0 && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-900/20 border border-amber-800/50">
          <Activity className="h-5 w-5 text-amber-500" />
          <div>
            <span className="text-sm text-amber-400">触发限速 {batch.rateLimitHits} 次</span>
            <p className="text-xs text-amber-500/80">系统已自动降低并发以适应 API 限制</p>
          </div>
        </div>
      )}
    </div>
  );
}
