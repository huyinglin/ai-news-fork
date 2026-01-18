/**
 * Update Progress Component
 * T064: Displays workflow progress with polling
 */

'use client';

import { useEffect, useState } from 'react';
import { api } from '~/trpc/react';

interface UpdateProgressProps {
  workflowId: string;
  onComplete: (success: boolean) => void;
}

type WorkflowStatus = 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'TERMINATED' | 'UNKNOWN';

const statusConfig: Record<WorkflowStatus, { label: string; color: string; done: boolean }> = {
  RUNNING: { label: 'Processing...', color: 'text-blue-600', done: false },
  COMPLETED: { label: 'Completed', color: 'text-green-600', done: true },
  FAILED: { label: 'Failed', color: 'text-red-600', done: true },
  CANCELLED: { label: 'Cancelled', color: 'text-yellow-600', done: true },
  TERMINATED: { label: 'Terminated', color: 'text-red-600', done: true },
  UNKNOWN: { label: 'Unknown', color: 'text-gray-500', done: false },
};

export function UpdateProgress({ workflowId, onComplete }: UpdateProgressProps) {
  const [pollInterval, setPollInterval] = useState<number | false>(2000);

  const { data } = api.subscription.getStatus.useQuery(
    { workflowId },
    {
      refetchInterval: pollInterval,
      enabled: !!workflowId,
    }
  );

  useEffect(() => {
    if (!data) return;

    const status = data.status as WorkflowStatus;
    const config = statusConfig[status] ?? statusConfig.UNKNOWN;

    if (config.done) {
      // Stop polling when workflow is done
      setPollInterval(false);
      // Notify parent after a short delay to show final status
      const timer = setTimeout(() => {
        onComplete(status === 'COMPLETED' && !data.error);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [data, onComplete]);

  const status = (data?.status ?? 'RUNNING') as WorkflowStatus;
  const config = statusConfig[status] ?? statusConfig.UNKNOWN;
  const errorMessage = data?.error;

  return (
    <div className="rounded-md bg-gray-50 p-3">
      <div className="flex items-center gap-3">
        {/* Spinner or checkmark */}
        {!config.done ? (
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
        ) : status === 'COMPLETED' ? (
          <svg
            className="h-4 w-4 text-green-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        ) : (
          <svg
            className="h-4 w-4 text-red-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        )}

        <div className="flex-1">
          <span className={`text-sm font-medium ${config.color}`}>{config.label}</span>
          {!config.done && (
            <p className="text-xs text-gray-500">Fetching updates and generating report...</p>
          )}
        </div>
      </div>

      {/* Progress bar animation */}
      {!config.done && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-gray-200">
          <div className="h-full w-full animate-pulse bg-blue-500" />
        </div>
      )}

      {/* Error message display */}
      {errorMessage && (
        <div className="mt-2 rounded border border-red-200 bg-red-50 p-2">
          <p className="text-xs font-medium text-red-700">Error Details:</p>
          <p className="mt-1 break-words text-xs text-red-600">{errorMessage}</p>
        </div>
      )}
    </div>
  );
}
