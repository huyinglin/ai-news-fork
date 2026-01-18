/**
 * Source Type Filter Component
 * Feature: Unified Subscription Management
 * Uses Ant Design Button and Badge
 *
 * Filter tabs for different subscription source types
 */

'use client';

import { Badge, Button, Space } from 'antd';
import { Code2, FileText, Flame, LayoutGrid, Newspaper, Rss } from 'lucide-react';
import type { SubscriptionSourceType } from '~/server/api/schemas/subscriptionSource';

interface SourceTypeFilterProps {
  value: SubscriptionSourceType | 'ALL';
  onChange: (type: SubscriptionSourceType | 'ALL') => void;
  counts?: Record<SubscriptionSourceType | 'ALL', number>;
}

const SOURCE_TYPE_CONFIG: Record<
  SubscriptionSourceType | 'ALL',
  {
    label: string;
    icon: React.ElementType;
  }
> = {
  ALL: {
    label: '全部',
    icon: LayoutGrid,
  },
  GITHUB_REPO: {
    label: 'GitHub',
    icon: Code2,
  },
  YOUTUBE_CHANNEL: {
    label: 'YouTube',
    icon: Flame,
  },
  HACKER_NEWS: {
    label: 'HackerNews',
    icon: Newspaper,
  },
  ARXIV: {
    label: 'arXiv',
    icon: FileText,
  },
  RSS_FEED: {
    label: 'RSS',
    icon: Rss,
  },
};

export function SourceTypeFilter({ value, onChange, counts }: SourceTypeFilterProps) {
  const types: Array<SubscriptionSourceType | 'ALL'> = [
    'ALL',
    'GITHUB_REPO',
    'YOUTUBE_CHANNEL',
    'HACKER_NEWS',
    'ARXIV',
    'RSS_FEED',
  ];

  return (
    <Space wrap>
      {types.map((type) => {
        const config = SOURCE_TYPE_CONFIG[type];
        const Icon = config.icon;
        const isActive = value === type;
        const count = counts?.[type];

        return (
          <Badge key={type} count={count} size="small" offset={[-5, 0]}>
            <Button
              type={isActive ? 'primary' : 'default'}
              onClick={() => onChange(type)}
              icon={<Icon className="size-4" />}
              shape="round"
            >
              {config.label}
            </Button>
          </Badge>
        );
      })}
    </Space>
  );
}
