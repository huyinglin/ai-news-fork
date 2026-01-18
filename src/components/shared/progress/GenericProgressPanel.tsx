/**
 * GenericProgressPanel Component
 * A reusable progress panel for task progress visualization
 *
 * This component provides a consistent UI for displaying task progress across
 * different features (AI News, Hacker News, etc.) with support for:
 * - Real-time progress updates via SSE subscription
 * - Historical event loading for resuming sessions
 * - Cancellation support
 * - Connection status indicators
 * - Elapsed time tracking
 * - Warning for long-running tasks
 */

'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Check, Loader2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ProgressStep } from './ProgressStep';
import type { BaseProgressEvent, ConnectionStatus, GenericProgressPanelProps } from './types';
import { useProgressState } from './useProgressState';

/**
 * ConnectionStatusBadge Component
 * Displays a visual indicator for the current connection status
 */
function ConnectionStatusBadge({ status }: { status: ConnectionStatus }) {
  if (status === 'connected') return null;

  const config = {
    connecting: { text: '连接中', color: '#71717a' },
    reconnecting: { text: '重连中', color: '#f59e0b' },
    disconnected: { text: '已断开', color: '#ef4444' },
  };

  const { text, color } = config[status];

  return (
    <span
      className="ml-2 rounded-full px-2 py-0.5 text-xs"
      style={{ background: `${color}20`, color }}
      data-testid="connection-status"
    >
      {text}
    </span>
  );
}

/**
 * GenericProgressPanel
 * A reusable progress panel component that can be configured for different task types
 *
 * @template TEvent - The event type extending BaseProgressEvent
 * @template TEventType - String literal type for event types
 */
export function GenericProgressPanel<TEvent extends BaseProgressEvent, TEventType extends string>({
  jobId,
  config,
  onComplete,
  onCancel,
  loadHistory = false,
  useHistoryQuery,
  useSubscription,
  useCancelMutation,
  onInvalidate,
}: GenericProgressPanelProps<TEvent, TEventType>) {
  const [isCancelling, setIsCancelling] = useState(false);

  const {
    events,
    connectionStatus,
    setConnectionStatus,
    elapsed,
    stepStates,
    currentStatus,
    isRunning,
    lastEventIdRef,
    historyLoadedRef,
    handleNewEvent,
    loadHistoricalEvents,
  } = useProgressState<TEvent, TEventType>({
    stepOrder: config.stepOrder,
    stepLabels: config.stepLabels,
    terminalEvents: config.terminalEvents,
  });

  // History query - only enabled when loadHistory is true and not already loaded
  const historyQuery = useHistoryQuery(jobId, loadHistory && !historyLoadedRef.current);

  // Cancel mutation
  const cancelMutation = useCancelMutation();

  // Load historical events when data arrives
  useEffect(() => {
    if (historyQuery.data && !historyLoadedRef.current) {
      historyLoadedRef.current = true;
      loadHistoricalEvents(historyQuery.data.events);

      // Check if the last historical event is a terminal event
      const lastEvent = historyQuery.data.events[historyQuery.data.events.length - 1];
      if (lastEvent) {
        const eventType = lastEvent.type as TEventType;
        if (config.terminalEvents.includes(eventType)) {
          // Handle terminal events from history
          if (eventType === 'CANCELLED' || eventType === ('cancelled' as TEventType)) {
            onInvalidate?.();
            onCancel?.();
          } else {
            onInvalidate?.();
            onComplete?.();
          }
        }
      }
    }
  }, [
    historyQuery.data,
    loadHistoricalEvents,
    historyLoadedRef,
    config.terminalEvents,
    onComplete,
    onCancel,
    onInvalidate,
  ]);

  // Subscribe to real-time updates
  useSubscription(jobId, lastEventIdRef.current, {
    onStarted: () => setConnectionStatus('connected'),
    onData: (event) => {
      handleNewEvent(event);
      const eventType = event.type as TEventType;
      if (config.terminalEvents.includes(eventType)) {
        // Handle different terminal events appropriately
        if (eventType === 'CANCELLED' || eventType === ('cancelled' as TEventType)) {
          setIsCancelling(false);
          onInvalidate?.();
          onCancel?.();
        } else {
          onInvalidate?.();
          onComplete?.();
        }
      }
    },
    onError: () => setConnectionStatus('reconnecting'),
  });

  // Handle cancel button click
  const handleCancel = useCallback(() => {
    if (isCancelling || cancelMutation.isPending || !isRunning) return;
    setIsCancelling(true);
    cancelMutation.mutate();
    // Don't call onInvalidate/onCancel here - let the CANCELLED event handle state updates
    // The isCancelling flag prevents double clicks while waiting for the event
  }, [isCancelling, isRunning, cancelMutation]);

  // Warning timeout - default to 15 minutes
  const warningTimeout = config.warningTimeoutSeconds ?? 15 * 60;

  // Loading state when fetching history
  if (loadHistory && historyQuery.isLoading) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex items-center justify-center rounded-2xl py-12"
        style={{
          background: '#111111',
          border: '1px solid #27272a',
        }}
        role="status"
        aria-live="polite"
        data-testid="progress-loading"
      >
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="size-6 animate-spin" style={{ color: config.accentColor }} />
          <span className="text-sm" style={{ color: '#71717a' }}>
            正在恢复进度...
          </span>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="overflow-hidden rounded-2xl"
      style={{
        background: '#111111',
        border: '1px solid #27272a',
      }}
      role="region"
      aria-label="任务进度"
      aria-live="polite"
      data-testid="progress-panel"
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-6 py-4"
        style={{ borderBottom: '1px solid #27272a' }}
        data-testid="progress-header"
      >
        <div className="flex items-center gap-3">
          {/* Status Icon */}
          {isRunning && (
            <Loader2
              className="size-5 animate-spin"
              style={{ color: config.accentColor }}
              data-testid="status-in-progress"
            />
          )}
          {currentStatus === 'completed' && (
            <div
              className="flex size-5 items-center justify-center rounded-full"
              style={{ background: config.accentColor }}
              data-testid="status-completed"
            >
              <Check className="size-3" style={{ color: '#0a0a0a' }} strokeWidth={3} />
            </div>
          )}
          {currentStatus === 'failed' && (
            <div
              className="flex size-5 items-center justify-center rounded-full"
              style={{ background: '#f87171' }}
              data-testid="status-failed"
            >
              <X className="size-3" style={{ color: '#0a0a0a' }} strokeWidth={3} />
            </div>
          )}
          {currentStatus === 'cancelled' && (
            <div
              className="flex size-5 items-center justify-center rounded-full"
              style={{ background: '#71717a' }}
              data-testid="status-cancelled"
            >
              <X className="size-3" style={{ color: '#0a0a0a' }} strokeWidth={3} />
            </div>
          )}

          {/* Status Title */}
          <span className="font-medium" style={{ color: '#fafafa' }}>
            {isRunning && config.runningTitle}
            {currentStatus === 'completed' && '任务完成'}
            {currentStatus === 'failed' && '任务失败'}
            {currentStatus === 'cancelled' && '已取消'}
          </span>

          {/* Connection Status Badge */}
          {isRunning && <ConnectionStatusBadge status={connectionStatus} />}
        </div>

        {/* Cancel Button */}
        {isRunning && (
          <motion.button
            onClick={handleCancel}
            disabled={isCancelling || cancelMutation.isPending}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="cursor-pointer rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              background: 'rgba(248, 113, 113, 0.1)',
              border: '1px solid rgba(248, 113, 113, 0.2)',
              color: '#f87171',
            }}
            data-testid="cancel-btn"
          >
            {isCancelling || cancelMutation.isPending ? '取消中...' : '取消'}
          </motion.button>
        )}
      </div>

      {/* Steps List */}
      <div className="space-y-3 p-6" role="list" aria-label="任务步骤" data-testid="progress-steps">
        {config.stepOrder.map((stepType, index) => {
          const state = stepStates.get(stepType);
          if (!state) return null;

          // Skip STARTED step as it's typically internal
          if (stepType === ('STARTED' as TEventType)) return null;

          return (
            <motion.div
              key={stepType}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.05 }}
            >
              <ProgressStep step={state} accentColor={config.accentColor} />
            </motion.div>
          );
        })}
      </div>

      {/* Long-running Task Warning */}
      <AnimatePresence>
        {isRunning && elapsed > warningTimeout && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mx-6 mb-6 flex items-center gap-3 rounded-xl px-4 py-3"
            style={{
              background: 'rgba(251, 191, 36, 0.1)',
              border: '1px solid rgba(251, 191, 36, 0.2)',
            }}
            data-testid="warning-message"
          >
            <AlertTriangle className="size-4 flex-shrink-0" style={{ color: '#fbbf24' }} />
            <span className="text-sm" style={{ color: '#fbbf24' }}>
              任务执行时间较长（已超过 {Math.floor(warningTimeout / 60)}{' '}
              分钟），请耐心等待或考虑取消
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <div
        className="flex items-center justify-between px-6 py-4"
        style={{ borderTop: '1px solid #27272a' }}
        data-testid="progress-footer"
      >
        <span className="text-sm" style={{ color: '#71717a' }}>
          {events.length > 0 && `已处理 ${events.length} 个事件`}
        </span>
        <span className="text-sm tabular-nums" style={{ color: '#71717a' }}>
          {elapsed > 0 && formatElapsedTime(elapsed)}
        </span>
      </div>
    </motion.div>
  );
}

/**
 * Format elapsed time as MM:SS
 */
function formatElapsedTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
}

export default GenericProgressPanel;
