/**
 * Subscription Detail Component
 * Displays subscription information with recent reports
 */

'use client';

import { Button, Card } from 'antd';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '~/trpc/react';
import { CycleSelector } from './CycleSelector';
import { UpdateProgress } from './UpdateProgress';

type UpdateCycle = 'DAILY' | 'WEEKLY';

interface SubscriptionDetailProps {
  id: string;
}

export function SubscriptionDetail({ id }: SubscriptionDetailProps) {
  const [isUpdating, setIsUpdating] = useState(false);
  const [currentWorkflowId, setCurrentWorkflowId] = useState<string | null>(null);

  const {
    data: subscription,
    isLoading,
    isError,
    error,
  } = api.subscription.getById.useQuery({ id });

  const { data: reports } = api.report.list.useQuery(
    { subscriptionId: id, pageSize: 10 },
    { enabled: !!subscription }
  );

  const utils = api.useUtils();

  // Trigger update mutation
  const triggerUpdate = api.subscription.triggerUpdate.useMutation({
    onSuccess: (data) => {
      setCurrentWorkflowId(data.workflowId);
      setIsUpdating(true);
    },
    onError: () => {
      setIsUpdating(false);
    },
  });

  // Update cycle mutation
  const updateCycleMutation = api.subscription.update.useMutation({
    onSuccess: () => {
      void utils.subscription.getById.invalidate({ id });
    },
  });

  // Toggle status mutation
  const toggleStatus = api.subscription.toggleStatus.useMutation({
    onSuccess: () => {
      void utils.subscription.getById.invalidate({ id });
      void utils.subscription.list.invalidate();
      void utils.subscription.stats.invalidate();
    },
  });

  // Delete mutation
  const deleteSubscription = api.subscription.delete.useMutation({
    onSuccess: () => {
      void utils.subscription.list.invalidate();
      void utils.subscription.stats.invalidate();
      window.location.href = '/subscriptions';
    },
  });

  const handleUpdateComplete = (success: boolean) => {
    setIsUpdating(false);
    setCurrentWorkflowId(null);
    if (success) {
      void utils.subscription.getById.invalidate({ id });
      void utils.subscription.list.invalidate();
      void utils.subscription.stats.invalidate();
      void utils.report.list.invalidate({ subscriptionId: id });
    }
  };

  const handleTriggerUpdate = () => {
    if (subscription?.status === 'PAUSED') return;
    triggerUpdate.mutate({ id });
  };

  const handleCycleChange = (newCycle: UpdateCycle) => {
    updateCycleMutation.mutate({ id, updateCycle: newCycle });
  };

  const handleToggleStatus = () => {
    toggleStatus.mutate({ id });
  };

  const handleDelete = () => {
    if (
      confirm(
        'Are you sure you want to delete this subscription? All related reports will also be deleted.'
      )
    ) {
      deleteSubscription.mutate({ id });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-md bg-red-50 p-4 text-red-700">
        Error loading subscription: {error.message}
      </div>
    );
  }

  if (!subscription) {
    return (
      <div className="py-12 text-center">
        <p className="text-gray-500">Subscription not found.</p>
        <Link href="/subscriptions">
          <Button type="primary" className="mt-4">
            Back to Subscriptions
          </Button>
        </Link>
      </div>
    );
  }

  const statusColors = {
    ACTIVE: 'bg-green-100 text-green-800',
    PAUSED: 'bg-yellow-100 text-yellow-800',
    ERROR: 'bg-red-100 text-red-800',
  };

  return (
    <div className="space-y-6">
      {/* Back button */}
      <Link
        href="/subscriptions"
        className="inline-flex items-center text-sm text-gray-600 hover:text-gray-900"
      >
        <svg className="mr-1 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Back to Subscriptions
      </Link>

      {/* Subscription Info Card */}
      <Card
        title={
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xl font-semibold">
                <a
                  href={subscription.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 hover:underline"
                >
                  {subscription.repoOwner}/{subscription.repoName}
                </a>
              </span>
              <div className="mt-2 flex items-center gap-3">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[subscription.status as keyof typeof statusColors]}`}
                >
                  {subscription.status}
                </span>
                <CycleSelector
                  value={subscription.updateCycle as UpdateCycle}
                  onChange={handleCycleChange}
                  disabled={updateCycleMutation.isPending || isUpdating}
                  size="sm"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="small"
                onClick={handleTriggerUpdate}
                disabled={subscription.status === 'PAUSED' || isUpdating || triggerUpdate.isPending}
                className={
                  subscription.status === 'ERROR'
                    ? 'text-orange-600 hover:bg-orange-50'
                    : 'text-blue-600 hover:bg-blue-50'
                }
              >
                {triggerUpdate.isPending
                  ? 'Starting...'
                  : isUpdating
                    ? 'Updating...'
                    : subscription.status === 'ERROR'
                      ? 'Retry'
                      : 'Update Now'}
              </Button>
              <Button
                size="small"
                onClick={handleToggleStatus}
                disabled={toggleStatus.isPending || isUpdating}
              >
                {subscription.status === 'ACTIVE' ? 'Pause' : 'Resume'}
              </Button>
              <Button
                size="small"
                onClick={handleDelete}
                disabled={deleteSubscription.isPending || isUpdating}
                danger
              >
                Delete
              </Button>
            </div>
          </div>
        }
      >
        {/* Update progress indicator */}
        {isUpdating && currentWorkflowId && (
          <div className="mb-4">
            <UpdateProgress workflowId={currentWorkflowId} onComplete={handleUpdateComplete} />
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-500">Created:</span>{' '}
            <span className="font-medium">
              {new Date(subscription.createdAt).toLocaleDateString()}
            </span>
          </div>
          <div>
            <span className="text-gray-500">Last Updated:</span>{' '}
            <span className="font-medium">
              {subscription.lastFetchedAt
                ? new Date(subscription.lastFetchedAt).toLocaleDateString()
                : 'Never'}
            </span>
          </div>
          <div>
            <span className="text-gray-500">Repository URL:</span>{' '}
            <a
              href={subscription.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-blue-600 hover:underline"
            >
              {subscription.repoUrl}
            </a>
          </div>
        </div>
      </Card>

      {/* Recent Reports Card */}
      <Card title={<span className="text-lg font-semibold">Recent Reports</span>}>
        {reports?.items && reports.items.length > 0 ? (
          <div className="space-y-3">
            {reports.items.map((report) => (
              <Link
                key={report.id}
                href={`/reports/${report.id}`}
                className="block rounded-lg border p-4 transition-colors hover:bg-gray-50"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-medium">{report.title}</h4>
                    <p className="mt-1 line-clamp-2 text-sm text-gray-600">{report.summary}</p>
                  </div>
                  <div className="ml-4 flex flex-col items-end">
                    <span className="text-sm text-gray-500">
                      {new Date(report.createdAt).toLocaleDateString()}
                    </span>
                    {report.hasChanges ? (
                      <span className="mt-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                        Has Changes
                      </span>
                    ) : (
                      <span className="mt-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                        No Changes
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-gray-500">
            <p>No reports yet.</p>
            <p className="mt-2 text-sm">
              Click &quot;Update Now&quot; to generate your first report.
            </p>
          </div>
        )}

        {reports?.items && reports.items.length > 0 && (
          <div className="mt-4 text-center">
            <Link href={`/reports?subscriptionId=${id}`}>
              <Button size="small">View All Reports</Button>
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
}
