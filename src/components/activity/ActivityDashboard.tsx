/**
 * ActivityDashboard Component
 * T19: Main container for activity tracking and display
 */

'use client';

import { useVirtualizer } from '@tanstack/react-virtual';
import { Button, Card } from 'antd';
import { useCallback, useMemo, useRef, useState } from 'react';
import { api } from '~/trpc/react';
import {
  type ActivityType,
  ActivityTypeFilter,
  type DateRange,
  DateRangeFilter,
  FetchProgress,
  type FetchProgressItem,
  MissingDataAlert,
  RepoActivityCard,
} from './index';

// Default to last 7 days
function getDefaultDateRange(): DateRange {
  const endDate = new Date();
  endDate.setHours(23, 59, 59, 999);
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 7);
  startDate.setHours(0, 0, 0, 0);
  return { startDate, endDate };
}

export function ActivityDashboard() {
  // State
  const [dateRange, setDateRange] = useState<DateRange>(getDefaultDateRange);
  const [selectedTypes, setSelectedTypes] = useState<ActivityType[]>([
    'COMMIT',
    'ISSUE',
    'PULL_REQUEST',
  ]);
  const [workflowIds, setWorkflowIds] = useState<string[]>([]);

  // Refs for virtualization
  const parentRef = useRef<HTMLDivElement>(null);

  // Queries
  const {
    data: activityData,
    isLoading: isLoadingActivities,
    refetch: refetchActivities,
  } = api.activity.getByDateRange.useQuery(
    {
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
      types: selectedTypes,
      limit: 100,
    },
    {
      staleTime: 30000, // 30 seconds
    }
  );

  // Fetch status polling (only when workflows are running)
  const { data: fetchStatuses } = api.activity.getFetchStatus.useQuery(
    { workflowIds },
    {
      enabled: workflowIds.length > 0,
      refetchInterval: 2000, // Poll every 2 seconds
    }
  );

  // Mutations
  const fetchMissingMutation = api.activity.fetchMissingData.useMutation({
    onSuccess: (data) => {
      // Extract workflow IDs from the workflows array
      const ids = data.workflows.map((w) => w.workflowId);
      setWorkflowIds(ids);
    },
  });

  // Derived state
  const missingDates = useMemo(() => {
    return activityData?.coverage.missing ?? [];
  }, [activityData?.coverage.missing]);

  const fetchProgressItems: FetchProgressItem[] = useMemo(() => {
    if (!fetchStatuses) return [];

    return fetchStatuses.map((status) => {
      // Type assertion for result which contains itemsCount
      const result = status.result as { itemsCount?: number } | undefined;
      return {
        workflowId: status.workflowId,
        subscriptionId: status.workflowId.split(':')[1] ?? '',
        date: status.workflowId.split(':')[2] ?? '',
        status: status.status,
        error: status.error,
        itemsCount: result?.itemsCount,
      };
    });
  }, [fetchStatuses]);

  const isFetching = useMemo(() => {
    return (
      fetchMissingMutation.isPending ||
      fetchProgressItems.some((item) => item.status === 'RUNNING' || item.status === 'PENDING')
    );
  }, [fetchMissingMutation.isPending, fetchProgressItems]);

  // Check if all fetches are complete
  const allFetchesComplete = useMemo(() => {
    if (workflowIds.length === 0) return true;
    return fetchProgressItems.every(
      (item) =>
        item.status === 'COMPLETED' || item.status === 'FAILED' || item.status === 'NOT_FOUND'
    );
  }, [workflowIds.length, fetchProgressItems]);

  // Refetch activities when all workflows complete
  const prevAllComplete = useRef(allFetchesComplete);
  if (allFetchesComplete && !prevAllComplete.current && workflowIds.length > 0) {
    void refetchActivities();
    setWorkflowIds([]);
  }
  prevAllComplete.current = allFetchesComplete;

  // Group activities by repo
  const groupedActivities = useMemo(() => {
    if (!activityData?.items) return [];

    const groups = new Map<
      string,
      {
        repoOwner: string;
        repoName: string;
        repoUrl: string;
        activities: typeof activityData.items;
      }
    >();

    for (const item of activityData.items) {
      const key = `${item.repoOwner}/${item.repoName}`;
      if (!groups.has(key)) {
        groups.set(key, {
          repoOwner: item.repoOwner,
          repoName: item.repoName,
          repoUrl: `https://github.com/${item.repoOwner}/${item.repoName}`,
          activities: [],
        });
      }
      groups.get(key)?.activities.push(item);
    }

    return Array.from(groups.values());
  }, [activityData?.items]);

  // Activity type counts
  const typeCounts = useMemo(() => {
    const counts = { COMMIT: 0, ISSUE: 0, PULL_REQUEST: 0 };
    for (const item of activityData?.items ?? []) {
      if (item.type in counts) {
        counts[item.type as keyof typeof counts]++;
      }
    }
    return counts;
  }, [activityData?.items]);

  // Virtualization for repo cards
  const virtualizer = useVirtualizer({
    count: groupedActivities.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 300, // Estimated height of each repo card
    overscan: 2,
  });

  // Handlers
  const handleFetchMissing = useCallback(() => {
    if (missingDates.length === 0) return;

    // Get all subscription IDs from the current data
    const subscriptionIds = [
      ...new Set(activityData?.items.map((item) => item.subscriptionId) ?? []),
    ];

    if (subscriptionIds.length === 0) {
      // If no activities yet, we need to get subscriptions differently
      // For now, just show a message
      return;
    }

    fetchMissingMutation.mutate({
      subscriptionIds,
      dates: missingDates,
    });
  }, [missingDates, activityData?.items, fetchMissingMutation]);

  const handleDateRangeChange = useCallback((range: DateRange) => {
    setDateRange(range);
  }, []);

  const handleTypeFilterChange = useCallback((types: ActivityType[]) => {
    setSelectedTypes(types);
  }, []);

  // Loading state
  if (isLoadingActivities) {
    return (
      <div className="space-y-4">
        <Card title="Activity Dashboard">
          <div className="flex items-center justify-center py-12">
            <div className="text-center">
              <svg
                className="mx-auto h-8 w-8 animate-spin text-blue-500"
                fill="none"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
              <p className="mt-2 text-sm text-gray-500">Loading activities...</p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Activity Dashboard</h1>
          <p className="mt-1 text-sm text-gray-500">
            Track and analyze GitHub activity across your subscriptions
          </p>
        </div>

        <Button onClick={() => void refetchActivities()} disabled={isLoadingActivities}>
          <svg
            className={`mr-2 h-4 w-4 ${isLoadingActivities ? 'animate-spin' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <Card styles={{ body: { paddingTop: 24 } }}>
        <div className="space-y-4">
          <DateRangeFilter
            value={dateRange}
            onChange={handleDateRangeChange}
            disabled={isFetching}
          />
          <ActivityTypeFilter
            selected={selectedTypes}
            onChange={handleTypeFilterChange}
            counts={typeCounts}
            disabled={isFetching}
          />
        </div>
      </Card>

      {/* Missing data alert */}
      {missingDates.length > 0 && (
        <MissingDataAlert
          missingDates={missingDates}
          onFetch={handleFetchMissing}
          isFetching={isFetching}
        />
      )}

      {/* Fetch progress */}
      {workflowIds.length > 0 && <FetchProgress items={fetchProgressItems} showDetails={true} />}

      {/* Activity list */}
      {groupedActivities.length === 0 ? (
        <Card styles={{ body: { paddingTop: 48, paddingBottom: 48 } }}>
          <div className="text-center">
            <svg
              className="mx-auto h-12 w-12 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
              />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-gray-900">No activities</h3>
            <p className="mt-1 text-sm text-gray-500">
              No activities found for the selected period and filters.
            </p>
            {missingDates.length > 0 && (
              <div className="mt-4">
                <Button type="primary" onClick={handleFetchMissing} disabled={isFetching}>
                  Fetch Missing Data
                </Button>
              </div>
            )}
          </div>
        </Card>
      ) : (
        <div
          ref={parentRef}
          className="max-h-[600px] overflow-auto rounded-lg"
          style={{ contain: 'strict' }}
        >
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((virtualItem) => {
              const group = groupedActivities[virtualItem.index];
              if (!group) return null;

              return (
                <div
                  key={virtualItem.key}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualItem.start}px)`,
                  }}
                  data-index={virtualItem.index}
                  ref={virtualizer.measureElement}
                >
                  <div className="pb-4">
                    <RepoActivityCard
                      repoOwner={group.repoOwner}
                      repoName={group.repoName}
                      repoUrl={group.repoUrl}
                      activities={group.activities.map((a) => ({
                        type: a.type,
                        title: a.title,
                        url: a.url,
                        author: a.author,
                        authorAvatar: a.authorAvatar,
                        state: a.state,
                        commentCount: a.commentCount,
                        createdAt: new Date(a.createdAt),
                      }))}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Stats footer */}
      {activityData && (
        <div className="flex flex-wrap gap-4 text-sm text-gray-500">
          <span>{activityData.items.length} activities</span>
          <span>•</span>
          <span>{activityData.coverage.covered.length} days covered</span>
          {activityData.coverage.missing.length > 0 && (
            <>
              <span>•</span>
              <span className="text-yellow-600">
                {activityData.coverage.missing.length} days missing
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
