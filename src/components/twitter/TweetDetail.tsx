/**
 * Tweet Detail Component for Twitter
 * SignalRank Dark Theme
 */

'use client';

import {
  ArrowLeft,
  ArrowUpRight,
  Clock,
  Eye,
  Heart,
  Languages,
  MessageCircle,
  Repeat2,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';

import { api } from '~/trpc/react';

interface TweetDetailProps {
  id: string;
}

export function TweetDetail({ id }: TweetDetailProps) {
  const [avatarError, setAvatarError] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const {
    data: tweet,
    isLoading,
    isError,
    error,
    refetch,
  } = api.twitter.getDetail.useQuery({ id });

  if (isLoading) {
    return (
      <div className="space-y-6">
        {/* Back link skeleton */}
        <div className="h-5 w-24 animate-pulse rounded" style={{ background: '#1a1a1a' }} />

        {/* Content skeleton */}
        <div
          className="animate-pulse rounded-xl p-6"
          style={{ background: '#111111', border: '1px solid #1a1a1a' }}
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="size-12 rounded-full" style={{ background: '#1a1a1a' }} />
              <div className="space-y-2">
                <div className="h-4 w-32 rounded" style={{ background: '#1a1a1a' }} />
                <div className="h-3 w-20 rounded" style={{ background: '#1a1a1a' }} />
              </div>
            </div>
            <div className="space-y-2">
              <div className="h-4 w-full rounded" style={{ background: '#1a1a1a' }} />
              <div className="h-4 w-4/5 rounded" style={{ background: '#1a1a1a' }} />
              <div className="h-4 w-3/5 rounded" style={{ background: '#1a1a1a' }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <Link
          href="/twitter"
          className="inline-flex items-center gap-2 text-sm transition-colors"
          style={{ color: '#71717a' }}
        >
          <ArrowLeft className="size-4" />
          返回列表
        </Link>

        <div
          className="rounded-xl p-6 space-y-3"
          style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
          }}
        >
          <p className="text-sm" style={{ color: '#f87171' }}>
            加载失败: {error.message}
          </p>
          <button
            onClick={() => refetch()}
            className="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
            style={{
              background: 'transparent',
              color: '#fafafa',
              border: '1px solid #27272a',
            }}
          >
            重试
          </button>
        </div>
      </div>
    );
  }

  if (!tweet) {
    return (
      <div className="space-y-6">
        <Link
          href="/twitter"
          className="inline-flex items-center gap-2 text-sm transition-colors"
          style={{ color: '#71717a' }}
        >
          <ArrowLeft className="size-4" />
          返回列表
        </Link>

        <div
          className="rounded-xl p-8 text-center"
          style={{ background: '#111111', border: '1px solid #1a1a1a' }}
        >
          <p style={{ color: '#71717a' }}>推文不存在</p>
        </div>
      </div>
    );
  }

  const tweetUrl = `https://twitter.com/${tweet.author.username}/status/${tweet.tweetId}`;

  return (
    <div className="space-y-6">
      {/* Back link */}
      <Link
        href="/twitter"
        className="inline-flex items-center gap-2 text-sm transition-colors"
        style={{ color: '#71717a' }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.color = '#1DA1F2';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.color = '#71717a';
        }}
      >
        <ArrowLeft className="size-4" />
        返回列表
      </Link>

      {/* Tweet Card */}
      <article
        className="rounded-xl p-6"
        style={{
          background: '#111111',
          border: '1px solid #1a1a1a',
        }}
      >
        <div className="space-y-5">
          {/* Author Header */}
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              {tweet.author.profileImageUrl && !avatarError ? (
                <div className="relative size-12 shrink-0 overflow-hidden rounded-full">
                  <Image
                    src={tweet.author.profileImageUrl}
                    alt={tweet.author.displayName}
                    fill
                    className="object-cover"
                    onError={() => setAvatarError(true)}
                    unoptimized
                  />
                </div>
              ) : (
                <div
                  className="flex size-12 items-center justify-center rounded-full text-lg font-medium"
                  style={{ background: '#1DA1F2', color: '#fff' }}
                >
                  {tweet.author.displayName.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold" style={{ color: '#fafafa' }}>
                    {tweet.author.displayName}
                  </span>
                </div>
                <span className="text-sm" style={{ color: '#71717a' }}>
                  @{tweet.author.username}
                </span>
                {tweet.author.description && (
                  <p className="mt-1 max-w-md text-sm" style={{ color: '#a1a1aa' }}>
                    {tweet.author.description}
                  </p>
                )}
              </div>
            </div>

            <a
              href={tweetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg p-2 transition-all"
              style={{ color: '#71717a' }}
              title="查看原推"
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(29, 161, 242, 0.15)';
                e.currentTarget.style.color = '#1DA1F2';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = '#71717a';
              }}
            >
              <ArrowUpRight className="size-5" />
            </a>
          </div>

          {/* Tweet Content */}
          <div className="space-y-3">
            {/* Main content - Show Chinese by default, toggle to original */}
            <p
              className="text-lg leading-relaxed"
              style={{
                color: '#fafafa',
                lineHeight: 1.8,
              }}
            >
              {tweet.textCn ? (showOriginal ? tweet.text : tweet.textCn) : tweet.text}
            </p>

            {/* Toggle button */}
            {tweet.textCn && (
              <button
                onClick={() => setShowOriginal(!showOriginal)}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm transition-colors"
                style={{
                  color: '#71717a',
                  background: 'transparent',
                  border: '1px solid #27272a',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(29, 161, 242, 0.5)';
                  e.currentTarget.style.color = '#1DA1F2';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = '#27272a';
                  e.currentTarget.style.color = '#71717a';
                }}
              >
                <Languages className="size-4" />
                {showOriginal ? '中文' : '原文'}
              </button>
            )}
          </div>

          {/* Media */}
          {tweet.mediaUrls.length > 0 && (
            <div className="grid grid-cols-2 gap-2 overflow-hidden rounded-xl">
              {tweet.mediaUrls.map((url, index) => (
                <div
                  key={index}
                  className="relative aspect-video overflow-hidden rounded-lg"
                  style={{ background: '#1a1a1a' }}
                >
                  <Image src={url} alt={`Media ${index + 1}`} fill className="object-cover" />
                </div>
              ))}
            </div>
          )}

          {/* Time */}
          <div className="flex items-center gap-2 text-sm" style={{ color: '#52525b' }}>
            <Clock className="size-4" />
            <time>
              {new Date(tweet.tweetedAt).toLocaleString('zh-CN', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </time>
          </div>

          {/* Divider */}
          <div className="h-px" style={{ background: '#1a1a1a' }} />

          {/* Stats */}
          <div className="flex flex-wrap items-center gap-6 text-sm" style={{ color: '#71717a' }}>
            <div className="flex items-center gap-2">
              <Heart className="size-5" />
              <span style={{ color: '#a1a1aa' }}>{formatCount(tweet.likeCount)}</span>
              <span>赞</span>
            </div>
            <div className="flex items-center gap-2">
              <Repeat2 className="size-5" />
              <span style={{ color: '#a1a1aa' }}>{formatCount(tweet.retweetCount)}</span>
              <span>转发</span>
            </div>
            <div className="flex items-center gap-2">
              <MessageCircle className="size-5" />
              <span style={{ color: '#a1a1aa' }}>{formatCount(tweet.replyCount)}</span>
              <span>回复</span>
            </div>
            <div className="flex items-center gap-2">
              <Eye className="size-5" />
              <span style={{ color: '#a1a1aa' }}>{formatCount(tweet.viewCount)}</span>
              <span>浏览</span>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}

function formatCount(count: number): string {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1)}M`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}K`;
  }
  return count.toString();
}
