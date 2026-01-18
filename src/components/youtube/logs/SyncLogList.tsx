/**
 * SyncLogList Component
 * Feature: 009-youtube-analysis
 *
 * Displays a list of YouTube sync logs with expandable details
 */

'use client';

import { Skeleton, Tag } from 'antd';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import {
  AlertTriangle,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import { cn } from '~/lib/utils';
import { api } from '~/trpc/react';
import { BatchDetail } from './BatchDetail';

/**
 * Status icon component based on sync status
 */
function StatusIcon({ status }: { status: string }) {
  switch (status) {
    case 'completed':
      return <CheckCircle className="h-5 w-5 text-green-500" />;
    case 'failed':
      return <XCircle className="h-5 w-5 text-red-500" />;
    case 'running':
      return <Loader2 className="h-5 w-5 text-blue-500 animate-spin" />;
    default:
      return <AlertTriangle className="h-5 w-5 text-amber-500" />;
  }
}

/**
 * Format duration in ms to human readable format
 */
function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}秒`;
  return `${(ms / 60000).toFixed(1)}分钟`;
}

export function SyncLogList() {
  const [expandedLogs, setExpandedLogs] = useState<Set<string>>(new Set());

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage, refetch, isRefetching } =
    api.youtube.getSyncLogs.useInfiniteQuery(
      { limit: 20 },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor,
      }
    );

  const toggleExpand = useCallback((logId: string) => {
    setExpandedLogs((prev) => {
      const next = new Set(prev);
      if (next.has(logId)) {
        next.delete(logId);
      } else {
        next.add(logId);
      }
      return next;
    });
  }, []);

  // Flatten all pages into a single array
  const logs = data?.pages.flatMap((page) => page.logs) ?? [];

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="border border-zinc-800 rounded-lg p-4 bg-zinc-900/50">
            <Skeleton.Input
              active
              size="small"
              style={{ width: 192, height: 24, marginBottom: 8 }}
            />
            <Skeleton.Input active size="small" style={{ width: 384, height: 16 }} />
          </div>
        ))}
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center border border-zinc-800 rounded-lg bg-zinc-900/50">
        <ClipboardList className="mb-4 h-12 w-12 text-zinc-600" />
        <h3 className="mb-2 text-xl font-semibold text-zinc-300">暂无同步日志</h3>
        <p className="text-zinc-500">同步视频后将在此显示日志记录</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Refresh Button */}
      <div className="flex justify-end">
        <button
          onClick={() => void refetch()}
          disabled={isRefetching}
          className="flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={cn('h-4 w-4', isRefetching && 'animate-spin')} />
          {isRefetching ? '刷新中...' : '刷新'}
        </button>
      </div>

      {/* Log List */}
      {logs.map((log) => {
        const isExpanded = expandedLogs.has(log.id);
        const syncDuration = log.completedAt
          ? new Date(log.completedAt).getTime() - new Date(log.startedAt).getTime()
          : null;

        return (
          <div
            key={log.id}
            className="border border-zinc-800 rounded-lg bg-zinc-900/50 overflow-hidden"
          >
            {/* Header */}
            <button
              onClick={() => toggleExpand(log.id)}
              className="w-full flex items-center justify-between p-4 hover:bg-zinc-800/50 transition-colors text-left"
            >
              <div className="flex items-center gap-3">
                {isExpanded ? (
                  <ChevronDown className="h-5 w-5 text-zinc-500" />
                ) : (
                  <ChevronRight className="h-5 w-5 text-zinc-500" />
                )}
                <StatusIcon status={log.status} />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-zinc-200">
                      {formatDistanceToNow(new Date(log.startedAt), {
                        addSuffix: true,
                        locale: zhCN,
                      })}
                    </span>
                    <Tag
                      color={log.syncType === 'scheduled' ? 'processing' : 'default'}
                      bordered={log.syncType !== 'scheduled'}
                      className="text-xs"
                    >
                      {log.syncType === 'scheduled' ? '定时同步' : '手动触发'}
                    </Tag>
                  </div>
                  <div className="text-sm text-zinc-500 mt-0.5">
                    {new Date(log.startedAt).toLocaleString('zh-CN')}
                    {syncDuration && ` · 耗时 ${formatDuration(syncDuration)}`}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                {/* Channel Stats */}
                <div className="text-right">
                  <div className="text-sm">
                    <span className="text-green-500">{log.successChannels}</span>
                    <span className="text-zinc-500"> / </span>
                    <span className="text-zinc-400">{log.totalChannels}</span>
                    <span className="text-zinc-500 ml-1">频道</span>
                  </div>
                  {log.failedChannels > 0 && (
                    <div className="text-xs text-red-400">{log.failedChannels} 个失败</div>
                  )}
                </div>

                {/* New Videos */}
                <div className="text-right min-w-[80px]">
                  <div className="text-lg font-semibold text-blue-400">+{log.newVideosFound}</div>
                  <div className="text-xs text-zinc-500">新视频</div>
                </div>

                {/* Batch Cost */}
                {log.processingBatch && (
                  <div className="text-right min-w-[80px]">
                    <div className="text-sm font-medium text-amber-400">
                      ¥{log.processingBatch.totalCost.toFixed(4)}
                    </div>
                    <div className="text-xs text-zinc-500">处理成本</div>
                  </div>
                )}
              </div>
            </button>

            {/* Expanded Content */}
            {isExpanded && (
              <div className="border-t border-zinc-800 p-4 bg-zinc-900/30">
                {/* Channel Logs */}
                {log.channelLogs.length > 0 && (
                  <div className="mb-4">
                    <h4 className="text-sm font-medium text-zinc-400 mb-2">频道同步详情</h4>
                    <div className="space-y-2">
                      {log.channelLogs.map((channelLog) => (
                        <div
                          key={channelLog.id}
                          className="flex items-center justify-between p-2 rounded bg-zinc-800/50"
                        >
                          <div className="flex items-center gap-2">
                            {channelLog.status === 'success' ? (
                              <CheckCircle className="h-4 w-4 text-green-500" />
                            ) : channelLog.status === 'failed' ? (
                              <XCircle className="h-4 w-4 text-red-500" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 text-amber-500" />
                            )}
                            <span className="text-sm text-zinc-300">{channelLog.channelName}</span>
                          </div>
                          <div className="flex items-center gap-4 text-sm">
                            {channelLog.status === 'success' && (
                              <span className="text-green-400">+{channelLog.videosFound} 视频</span>
                            )}
                            {channelLog.status === 'failed' && channelLog.errorMessage && (
                              <span className="text-red-400 text-xs max-w-[200px] truncate">
                                {channelLog.errorMessage}
                              </span>
                            )}
                            <span className="text-zinc-500">
                              {formatDuration(channelLog.durationMs)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Batch Processing Details */}
                {log.processingBatch && <BatchDetail batch={log.processingBatch} />}
              </div>
            )}
          </div>
        );
      })}

      {/* Load More */}
      {hasNextPage && (
        <div className="flex justify-center py-4">
          <button
            onClick={() => void fetchNextPage()}
            disabled={isFetchingNextPage}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700 disabled:opacity-50 transition-colors"
          >
            {isFetchingNextPage ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                加载中...
              </>
            ) : (
              '加载更多'
            )}
          </button>
        </div>
      )}

      {/* End of list */}
      {!hasNextPage && logs.length > 0 && (
        <div className="py-4 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/50 px-4 py-2 text-sm text-zinc-500">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-600" />
            已加载全部 {logs.length} 条日志
          </div>
        </div>
      )}
    </div>
  );
}
