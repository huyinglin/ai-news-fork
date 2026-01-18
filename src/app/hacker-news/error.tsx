/**
 * Hacker News List Error Boundary
 * Feature: 005-hackernews-aggregator
 * R20: Error handling for list page
 */

'use client';

import { Button } from 'antd';
import Link from 'next/link';
import { useEffect } from 'react';

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function HackerNewsError({ error, reset }: ErrorProps) {
  useEffect(() => {
    // Log error to console in development
    console.error('Hacker News List Error:', error);
  }, [error]);

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <div className="flex flex-col items-center justify-center rounded-lg border bg-red-50 p-8 text-center">
        {/* Error icon */}
        <div className="mb-4 rounded-full bg-red-100 p-3">
          <svg
            className="h-8 w-8 text-red-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
        </div>

        <h2 className="mb-2 text-xl font-semibold text-gray-900">加载失败</h2>

        <p className="mb-6 max-w-md text-sm text-gray-600">
          无法加载热点新闻列表。这可能是网络问题或服务暂时不可用。
        </p>

        {/* Error digest for debugging */}
        {error.digest && <p className="mb-4 text-xs text-gray-400">错误代码: {error.digest}</p>}

        {/* Action buttons */}
        <div className="flex gap-3">
          <Button type="primary" onClick={reset}>
            重试
          </Button>
          <Link href="/">
            <Button>返回首页</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
