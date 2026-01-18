/**
 * Tweet Card Component for Twitter
 * SignalRank Dark Theme - Reading Optimized
 */

'use client';

import { ArrowUpRight, Eye, Heart, Languages, MessageCircle, Repeat2 } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { memo, useState } from 'react';

interface TweetCardProps {
  id: string;
  tweetId: string;
  text: string;
  textCn: string | null;
  mediaUrls: string[];
  likeCount: number;
  retweetCount: number;
  replyCount: number;
  viewCount: number;
  hotRank: number;
  tweetedAt: Date;
  author: {
    id: string;
    twitterId: string;
    username: string;
    displayName: string;
    profileImageUrl: string | null;
  };
}

function TweetCardComponent({
  id,
  tweetId,
  text,
  textCn,
  mediaUrls,
  likeCount,
  retweetCount,
  replyCount,
  viewCount,
  tweetedAt,
  author,
}: TweetCardProps) {
  const router = useRouter();
  const [avatarError, setAvatarError] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);

  const handleToggleLanguage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowOriginal(!showOriginal);
  };

  const handleCardClick = () => {
    router.push(`/twitter/${id}`);
  };

  const handleExternalClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const tweetUrl = `https://twitter.com/${author.username}/status/${tweetId}`;
  const showAvatar = author.profileImageUrl && !avatarError;

  return (
    <article
      onClick={handleCardClick}
      className="group cursor-pointer rounded-xl p-5 transition-all duration-300"
      style={{
        background: '#111111',
        border: '1px solid #1a1a1a',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = '#151515';
        e.currentTarget.style.borderColor = 'rgba(29, 161, 242, 0.3)';
        e.currentTarget.style.boxShadow = '0 4px 20px rgba(0, 0, 0, 0.3)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = '#111111';
        e.currentTarget.style.borderColor = '#1a1a1a';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      <div className="space-y-3">
        {/* Author Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {showAvatar ? (
              <div className="relative size-10 shrink-0 overflow-hidden rounded-full">
                <Image
                  src={author.profileImageUrl!}
                  alt={author.displayName}
                  fill
                  className="object-cover"
                  onError={() => setAvatarError(true)}
                  unoptimized
                />
              </div>
            ) : (
              <div
                className="flex size-10 items-center justify-center rounded-full text-sm font-medium"
                style={{ background: '#1DA1F2', color: '#fff' }}
              >
                {author.displayName.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold" style={{ color: '#fafafa' }}>
                  {author.displayName}
                </span>
              </div>
              <span className="text-sm" style={{ color: '#71717a' }}>
                @{author.username}
              </span>
            </div>
          </div>
          <a
            href={tweetUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleExternalClick}
            className="shrink-0 rounded-lg p-1.5 opacity-0 transition-all group-hover:opacity-100"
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
            <ArrowUpRight className="size-4" />
          </a>
        </div>

        {/* Tweet Content */}
        <div className="space-y-2">
          {/* Main content - Show Chinese by default, toggle to original */}
          <p
            className="text-sm leading-relaxed"
            style={{
              color: '#fafafa',
              lineHeight: 1.7,
            }}
          >
            {textCn ? (showOriginal ? text : textCn) : text}
          </p>

          {/* Toggle button */}
          {textCn && (
            <button
              onClick={handleToggleLanguage}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition-colors"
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
              <Languages className="size-3" />
              {showOriginal ? '中文' : '原文'}
            </button>
          )}
        </div>

        {/* Media Preview */}
        {mediaUrls.length > 0 && (
          <div className="grid grid-cols-2 gap-2 overflow-hidden rounded-lg">
            {mediaUrls.slice(0, 4).map((url, index) => (
              <div
                key={index}
                className="relative aspect-video overflow-hidden rounded-md"
                style={{ background: '#1a1a1a' }}
              >
                <Image src={url} alt={`Media ${index + 1}`} fill className="object-cover" />
              </div>
            ))}
          </div>
        )}

        {/* Meta */}
        <div className="flex items-center gap-4 pt-2 text-sm" style={{ color: '#71717a' }}>
          <span className="inline-flex items-center gap-1.5">
            <Heart className="size-3.5" />
            <span>{formatCount(likeCount)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Repeat2 className="size-3.5" />
            <span>{formatCount(retweetCount)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MessageCircle className="size-3.5" />
            <span>{formatCount(replyCount)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Eye className="size-3.5" />
            <span>{formatCount(viewCount)}</span>
          </span>
          <span className="ml-auto" style={{ color: '#52525b' }}>
            {formatTimeAgo(new Date(tweetedAt))}
          </span>
        </div>
      </div>
    </article>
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

function formatTimeAgo(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 60) {
    return `${diffMins}分钟前`;
  } else if (diffHours < 24) {
    return `${diffHours}小时前`;
  } else if (diffDays < 7) {
    return `${diffDays}天前`;
  } else {
    return date.toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
    });
  }
}

export const TweetCard = memo(TweetCardComponent);
export default TweetCard;
