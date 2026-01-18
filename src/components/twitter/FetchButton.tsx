/**
 * Fetch Button Component for Twitter
 * SignalRank Dark Theme
 */

'use client';

import { RefreshCw, Settings } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { api } from '~/trpc/react';

interface FetchButtonProps {
  onJobStarted: (jobId: string) => void;
  disabled?: boolean;
}

export function FetchButton({ onJobStarted, disabled }: FetchButtonProps) {
  const [isLoading, setIsLoading] = useState(false);

  const triggerFetch = api.twitter.triggerFetch.useMutation({
    onSuccess: (data) => {
      setIsLoading(false);
      if (data.success && data.jobId) {
        onJobStarted(data.jobId);
      }
    },
    onError: () => {
      setIsLoading(false);
    },
  });

  const handleClick = () => {
    if (isLoading || disabled) return;
    setIsLoading(true);
    triggerFetch.mutate();
  };

  return (
    <div className="flex items-center gap-3">
      <Link
        href="/twitter/settings"
        className="rounded-xl p-3 transition-all"
        style={{
          background: '#111111',
          border: '1px solid #27272a',
          color: '#71717a',
        }}
        title="设置"
        onMouseEnter={(e) => {
          e.currentTarget.style.background = '#1a1a1a';
          e.currentTarget.style.borderColor = '#3f3f46';
          e.currentTarget.style.color = '#fafafa';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = '#111111';
          e.currentTarget.style.borderColor = '#27272a';
          e.currentTarget.style.color = '#71717a';
        }}
      >
        <Settings className="size-5" />
      </Link>

      <button
        onClick={handleClick}
        disabled={isLoading || disabled}
        className="group relative flex items-center gap-2 rounded-xl px-6 py-3 font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50"
        style={{
          background: 'linear-gradient(135deg, #1DA1F2 0%, #0d8ecf 100%)',
          color: '#fff',
          boxShadow: '0 4px 20px rgba(29, 161, 242, 0.3)',
        }}
        onMouseEnter={(e) => {
          if (!isLoading && !disabled) {
            e.currentTarget.style.boxShadow = '0 6px 30px rgba(29, 161, 242, 0.4)';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.boxShadow = '0 4px 20px rgba(29, 161, 242, 0.3)';
          e.currentTarget.style.transform = 'translateY(0)';
        }}
      >
        <RefreshCw className={`size-4 ${isLoading ? 'animate-spin' : ''}`} />
        <span>{isLoading ? '启动中...' : '立即抓取'}</span>
      </button>
    </div>
  );
}
