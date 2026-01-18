/**
 * RepoActivityCard Component
 * T18: Groups activities by repository
 */

'use client';

import { Card } from 'antd';
import { useState } from 'react';
import { ActivityItem, type ActivityItemProps } from './ActivityItem';

export interface RepoActivityCardProps {
  repoOwner: string;
  repoName: string;
  repoUrl: string;
  activities: Omit<ActivityItemProps, 'repoOwner' | 'repoName'>[];
  defaultExpanded?: boolean;
}

export function RepoActivityCard({
  repoOwner,
  repoName,
  repoUrl,
  activities,
  defaultExpanded = true,
}: RepoActivityCardProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  const commitCount = activities.filter((a) => a.type === 'COMMIT').length;
  const issueCount = activities.filter((a) => a.type === 'ISSUE').length;
  const prCount = activities.filter((a) => a.type === 'PULL_REQUEST').length;

  const cardTitle = (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        {/* GitHub icon */}
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100">
          <svg
            className="h-5 w-5 text-gray-600"
            fill="currentColor"
            viewBox="0 0 16 16"
            aria-hidden="true"
          >
            <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
          </svg>
        </div>

        <div>
          <span className="text-base font-semibold">
            <a
              href={repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-blue-600 hover:underline"
            >
              {repoOwner}/{repoName}
            </a>
          </span>
          <div className="mt-0.5 flex items-center gap-3 text-sm text-gray-500">
            {commitCount > 0 && <span>{commitCount} commits</span>}
            {issueCount > 0 && <span>{issueCount} issues</span>}
            {prCount > 0 && <span>{prCount} PRs</span>}
          </div>
        </div>
      </div>

      {/* Expand/collapse button */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700"
        aria-expanded={isExpanded}
        aria-label={isExpanded ? 'Collapse activities' : 'Expand activities'}
      >
        <svg
          className={`h-5 w-5 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
    </div>
  );

  return (
    <Card title={cardTitle} styles={{ header: { paddingBottom: 12 }, body: { paddingTop: 0 } }}>
      {isExpanded && activities.length > 0 && (
        <div className="space-y-2">
          {activities.map((activity, index) => (
            <ActivityItem key={`${activity.type}-${activity.url}-${index}`} {...activity} />
          ))}
        </div>
      )}

      {isExpanded && activities.length === 0 && (
        <p className="text-center text-sm text-gray-500">No activities in this period</p>
      )}
    </Card>
  );
}
