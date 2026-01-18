/**
 * Hacker News Detail Error Boundary
 * Feature: 005-hackernews-aggregator
 * R20: Error handling for detail page
 */

'use client';

import { Button } from 'antd';
import Link from 'next/link';
import { useEffect } from 'react';

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function HackerNewsDetailError({ error, reset }: ErrorProps) {
  useEffect(() => {
    // Log error to console in development
    console.error('Hacker News Detail Error:', error);
  }, [error]);

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      {/* Back link */}
      <Link
        href="/hacker-news"
        className="mb-6 inline-flex items-center text-sm text-gray-500 hover:text-gray-700"
      >
        <svg className="mr-2 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        返回列表
      </Link>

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
          无法加载新闻详情。这可能是网络问题或该新闻已被删除。
        </p>

        {/* Error digest for debugging */}
        {error.digest && <p className="mb-4 text-xs text-gray-400">错误代码: {error.digest}</p>}

        {/* Action buttons */}
        <div className="flex gap-3">
          <Button type="primary" onClick={reset}>
            重试
          </Button>
          <Link href="/hacker-news">
            <Button>返回列表</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
