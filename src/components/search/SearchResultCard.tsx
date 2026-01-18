/**
 * Search Result Card Component
 * T090: Displays a single search result with subscribe action
 */

'use client';

import { Button, Card } from 'antd';
import { api } from '~/trpc/react';

interface SearchResultCardProps {
  fullName: string;
  description: string;
  stars: number;
  url: string;
  isSubscribed: boolean;
  onSubscribed?: () => void;
}

export function SearchResultCard({
  fullName,
  description,
  stars,
  url,
  isSubscribed,
  onSubscribed,
}: SearchResultCardProps) {
  const utils = api.useUtils();

  const subscribe = api.subscription.create.useMutation({
    onSuccess: () => {
      void utils.search.repositories.invalidate();
      void utils.subscription.list.invalidate();
      void utils.subscription.stats.invalidate();
      onSubscribed?.();
    },
  });

  const handleSubscribe = () => {
    subscribe.mutate({ repoUrl: url });
  };

  const formatStars = (count: number): string => {
    if (count >= 1000) {
      return `${(count / 1000).toFixed(1)}k`;
    }
    return String(count);
  };

  return (
    <Card className="transition-shadow hover:shadow-md" styles={{ body: { padding: 16 } }}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-blue-600 hover:underline"
            >
              {fullName}
            </a>
          </h3>
          <p className="mt-1 line-clamp-2 text-sm text-gray-600">
            {description || 'No description'}
          </p>
          <div className="mt-2 flex items-center gap-3 text-sm text-gray-500">
            <span className="flex items-center gap-1">
              <svg className="h-4 w-4 text-yellow-500" fill="currentColor" viewBox="0 0 20 20">
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
              {formatStars(stars)}
            </span>
          </div>
        </div>
        <div className="flex-shrink-0">
          {isSubscribed ? (
            <Button size="small" disabled>
              Subscribed
            </Button>
          ) : (
            <Button
              type="primary"
              size="small"
              onClick={handleSubscribe}
              disabled={subscribe.isPending}
            >
              {subscribe.isPending ? 'Adding...' : 'Subscribe'}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
