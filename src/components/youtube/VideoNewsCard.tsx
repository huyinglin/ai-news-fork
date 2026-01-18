/**
 * Video News Card Component
 * SignalRank AI News Aggregator - Premium Desktop Card
 * Feature: 009-youtube-analysis
 */

'use client';

import { Bookmark, Clock, Play, Share2, Sparkles } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

export interface VideoNewsCardProps {
  /** Unique identifier */
  id: string;
  /** Video title */
  title: string;
  /** Thumbnail image URL */
  thumbnailUrl: string;
  /** Source name (e.g., "No Priors", "Lex Fridman") */
  sourceName: string;
  /** Source icon URL (optional) */
  sourceIconUrl?: string;
  /** Video duration in seconds */
  duration: number;
  /** Published timestamp */
  publishedAt: Date | string;
  /** AI-generated key takeaways (exactly 3) */
  takeaways: [string, string, string];
  /** Signal score (0-10) */
  signalScore: number;
  /** Tags for categorization */
  tags?: string[];
  /** Link to video detail page */
  href?: string;
  /** Bookmark click handler */
  onBookmark?: () => void;
  /** Share click handler */
  onShare?: () => void;
  /** Whether the video is bookmarked */
  isBookmarked?: boolean;
}

/**
 * Format duration from seconds to human-readable string
 */
function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);

  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return `${mins} min`;
}

/**
 * Format relative time from date
 */
function formatRelativeTime(date: Date | string): string {
  const now = new Date();
  const target = new Date(date);
  const diffMs = now.getTime() - target.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 60) {
    return `${diffMins} min ago`;
  }
  if (diffHours < 24) {
    return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  }
  if (diffDays < 7) {
    return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  }
  return target.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Get signal level label and color based on score
 */
function getSignalLevel(score: number): { label: string; colorClass: string } {
  if (score >= 8.5) {
    return {
      label: 'High Signal',
      colorClass: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    };
  }
  if (score >= 6.5) {
    return { label: 'Good Signal', colorClass: 'bg-blue-500/20 text-blue-400 border-blue-500/30' };
  }
  return { label: 'Low Signal', colorClass: 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30' };
}

export function VideoNewsCard({
  id,
  title,
  thumbnailUrl,
  sourceName,
  sourceIconUrl,
  duration,
  publishedAt,
  takeaways,
  signalScore,
  tags = [],
  href,
  onBookmark,
  onShare,
  isBookmarked = false,
}: VideoNewsCardProps) {
  const signal = getSignalLevel(signalScore);
  const detailHref = href ?? `/youtube/${id}`;

  return (
    <article className="group relative flex gap-5 rounded-2xl border border-zinc-800/50 bg-zinc-900/60 p-4 backdrop-blur-md transition-all duration-300 hover:border-zinc-700/80 hover:shadow-lg hover:shadow-zinc-900/50">
      {/* Part 1: Left Column - The Visual Hook */}
      <Link href={detailHref} className="relative w-72 flex-shrink-0 overflow-hidden rounded-xl">
        {/* Thumbnail Container - 16:9 Aspect Ratio */}
        <div className="relative aspect-video overflow-hidden rounded-xl bg-zinc-800">
          {thumbnailUrl ? (
            <Image
              src={thumbnailUrl}
              alt={title}
              fill
              className="object-cover transition-transform duration-500 group-hover:scale-105"
              unoptimized
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <Play className="h-12 w-12 text-zinc-400" />
            </div>
          )}

          {/* Overlay 1: Source Badge - Top Left */}
          <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-md bg-zinc-900 px-2 py-1 shadow-sm">
            {sourceIconUrl ? (
              <Image
                src={sourceIconUrl}
                alt={sourceName}
                width={14}
                height={14}
                className="rounded-sm"
                unoptimized
              />
            ) : (
              <div className="h-3.5 w-3.5 rounded-sm bg-gradient-to-br from-blue-500 to-purple-600" />
            )}
            <span className="text-[11px] font-medium text-zinc-100">{sourceName}</span>
          </div>

          {/* Overlay 2: Duration Pill - Bottom Right */}
          <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 backdrop-blur-sm">
            <Clock className="h-3 w-3 text-white/80" />
            <span className="text-[11px] font-medium text-white">{formatDuration(duration)}</span>
          </div>
        </div>
      </Link>

      {/* Part 2: Right Column - The Intel Layer */}
      <div className="flex min-w-0 flex-1 flex-col justify-between py-1">
        {/* 2.1 Title Section */}
        <div>
          <Link href={detailHref}>
            <h3 className="line-clamp-2 text-xl font-bold leading-tight text-zinc-100 transition-colors group-hover:text-blue-400">
              {title}
            </h3>
          </Link>
        </div>

        {/* 2.2 The Intel Layer - AI Key Takeaways */}
        <div className="mt-3 space-y-2">
          {takeaways.map((takeaway) => (
            <div key={takeaway} className="flex items-start gap-2.5">
              {/* Custom Bullet - Blue Square */}
              <div className="mt-[7px] h-1.5 w-1.5 flex-shrink-0 rounded-full bg-blue-500" />
              <p className="text-sm leading-relaxed text-zinc-400">{takeaway}</p>
            </div>
          ))}
        </div>

        {/* 2.3 Footer Meta Section */}
        <div className="mt-4 flex items-center justify-between">
          {/* Left Side - Meta Info */}
          <div className="flex items-center gap-3">
            {/* Recency */}
            <span className="text-xs text-zinc-500">{formatRelativeTime(publishedAt)}</span>

            {/* Signal Score Badge */}
            <div
              className={`flex items-center gap-1 rounded-full border px-2 py-0.5 ${signal.colorClass}`}
            >
              <Sparkles className="h-3 w-3" />
              <span className="text-[11px] font-medium">{signal.label}</span>
              <span className="text-[10px] opacity-70">{signalScore.toFixed(1)}</span>
            </div>

            {/* Tags */}
            {tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-500"
              >
                {tag}
              </span>
            ))}
          </div>

          {/* Right Side - Actions (Hover Only) */}
          <div className="flex items-center gap-1 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                onBookmark?.();
              }}
              className={`rounded-lg p-2 transition-colors ${
                isBookmarked
                  ? 'bg-blue-900/30 text-blue-400'
                  : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-300'
              }`}
              aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark'}
            >
              <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                onShare?.();
              }}
              className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-300"
              aria-label="Share"
            >
              <Share2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
