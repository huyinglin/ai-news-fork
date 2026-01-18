/**
 * ActivityItem Component
 * T18: Displays a single activity (commit, issue, or PR)
 * Refactored to use shadcn/ui components with lucide-react icons
 */

'use client';

import { Avatar, Card, Tag } from 'antd';
import { CircleDot, GitCommit, GitPullRequest, MessageSquare } from 'lucide-react';
import { memo } from 'react';

export type ActivityType = 'COMMIT' | 'ISSUE' | 'PULL_REQUEST';
export type ActivityState = 'OPEN' | 'CLOSED' | 'MERGED' | null;

export interface ActivityItemProps {
  type: ActivityType;
  title: string;
  url: string;
  author: string;
  authorAvatar?: string | null;
  state?: ActivityState;
  commentCount: number;
  createdAt: Date;
  repoOwner?: string;
  repoName?: string;
}

const typeConfig: Record<ActivityType, { icon: React.ReactNode; label: string }> = {
  COMMIT: {
    icon: <GitCommit className="size-4 text-muted-foreground" />,
    label: 'Commit',
  },
  ISSUE: {
    icon: <CircleDot className="size-4 text-green-600" />,
    label: 'Issue',
  },
  PULL_REQUEST: {
    icon: <GitPullRequest className="size-4 text-purple-600" />,
    label: 'PR',
  },
};

const stateConfig: Record<NonNullable<ActivityState>, { label: string; color: string }> = {
  OPEN: { label: '开放', color: 'default' },
  CLOSED: { label: '已关闭', color: 'error' },
  MERGED: { label: '已合并', color: 'processing' },
};

function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return '今天';
  if (diffDays === 1) return '昨天';
  if (diffDays < 7) return `${diffDays} 天前`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} 周前`;
  return date.toLocaleDateString('zh-CN');
}

function ActivityItemComponent({
  type,
  title,
  url,
  author,
  authorAvatar,
  state,
  commentCount,
  createdAt,
  repoOwner,
  repoName,
}: ActivityItemProps) {
  const { icon } = typeConfig[type];
  const stateInfo = state ? stateConfig[state] : null;

  return (
    <Card
      variant="outlined"
      styles={{ body: { padding: 16 } }}
      className="transition-colors hover:bg-[var(--ant-color-fill-quaternary)]"
    >
      <div className="flex items-start gap-3">
        {/* Type icon */}
        <div className="mt-0.5 shrink-0" aria-label={typeConfig[type].label}>
          {icon}
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1">
          {/* Title */}
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="block truncate font-medium text-foreground hover:text-primary hover:underline"
            title={title}
          >
            {title}
          </a>

          {/* Meta info */}
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {/* Repo info */}
            {repoOwner && repoName && (
              <span className="text-muted-foreground/70">
                {repoOwner}/{repoName}
              </span>
            )}

            {/* Author */}
            <span className="flex items-center gap-1.5">
              {authorAvatar ? (
                <Avatar src={authorAvatar} alt={author} size={16}>
                  {author.slice(0, 2).toUpperCase()}
                </Avatar>
              ) : null}
              <span>{author}</span>
            </span>

            {/* State badge */}
            {stateInfo && (
              <Tag color={stateInfo.color} className="text-xs">
                {stateInfo.label}
              </Tag>
            )}

            {/* Comments */}
            {commentCount > 0 && (
              <span className="flex items-center gap-1">
                <MessageSquare className="size-3.5" />
                {commentCount}
              </span>
            )}

            {/* Time */}
            <span>{formatRelativeTime(createdAt)}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

export const ActivityItem = memo(ActivityItemComponent);
export default memo(ActivityItemComponent);
