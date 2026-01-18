/**
 * RSS Feed Filter Component
 * Feature: RSS Feed List Page
 */

'use client';

import { Badge, Button, Space, Spin } from 'antd';
import { Rss } from 'lucide-react';
import { api } from '~/trpc/react';

interface RssFeedFilterProps {
  selectedFeedId: string | null;
  onSelectFeed: (feedId: string | null) => void;
}

export function RssFeedFilter({ selectedFeedId, onSelectFeed }: RssFeedFilterProps) {
  const { data: feeds, isLoading } = api.rssFeed.getFeeds.useQuery();

  if (isLoading) {
    return (
      <Space>
        <Spin size="small" />
        <span className="text-stone-500">加载订阅源...</span>
      </Space>
    );
  }

  if (!feeds || feeds.length === 0) {
    return null;
  }

  const totalCount = feeds.reduce((sum, f) => sum + f.itemCount, 0);

  return (
    <Space wrap>
      {/* All feeds button */}
      <Badge count={totalCount} size="small" offset={[-5, 0]}>
        <Button
          type={selectedFeedId === null ? 'primary' : 'default'}
          onClick={() => onSelectFeed(null)}
          size="small"
          shape="round"
          icon={<Rss className="size-3.5" />}
        >
          全部
        </Button>
      </Badge>

      {/* Individual feed buttons */}
      {feeds.map((feed) => (
        <Badge key={feed.id} count={feed.itemCount} size="small" offset={[-5, 0]}>
          <Button
            type={selectedFeedId === feed.id ? 'primary' : 'default'}
            onClick={() => onSelectFeed(feed.id)}
            size="small"
            shape="round"
          >
            {feed.name}
          </Button>
        </Badge>
      ))}
    </Space>
  );
}

export default RssFeedFilter;
