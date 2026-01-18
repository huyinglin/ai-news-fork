/**
 * YouTube Video List Page
 * Feature: 009-youtube-analysis
 */

'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChannelFilter,
  ChronologicalScrubber,
  StatusFilter,
  type TimeSection,
  VideoNewsCard,
} from '~/components/youtube';
import { api } from '~/trpc/react';

// ============================================
// Helper Functions
// ============================================

/**
 * Generate placeholder takeaways from video data
 */
function generatePlaceholderTakeaways(video: {
  title: string;
  titleCn: string | null;
  description: string | null;
  status: string;
}): [string, string, string] {
  if (video.status === 'PENDING') {
    return ['等待 AI 分析...', '分析后将显示关键要点', '点击卡片开始分析'];
  }
  if (video.status === 'RUNNING') {
    return ['AI 正在分析中...', '请稍候片刻', '分析完成后将显示关键要点'];
  }
  if (video.status === 'FAILED') {
    return ['分析失败', '请重试或检查视频是否可访问', '点击卡片重新分析'];
  }

  // For other statuses, use description if available
  const desc = video.description ?? video.titleCn ?? video.title;
  const sentences = desc.split(/[.。!！?？\n]+/).filter((s) => s.trim().length > 10);

  return [
    sentences[0]?.trim().slice(0, 100) ?? '暂无摘要',
    sentences[1]?.trim().slice(0, 100) ?? '等待分析完成',
    sentences[2]?.trim().slice(0, 100) ?? '查看详情了解更多',
  ];
}

/**
 * Calculate signal score based on video metrics
 */
function calculateSignalScore(video: {
  viewCount: number | null;
  likeCount: number | null;
  status: string;
  hasCaptions: boolean;
}): number {
  let score = 5.0; // Base score

  // View count bonus (max +2)
  if (video.viewCount) {
    if (video.viewCount > 1000000) score += 2;
    else if (video.viewCount > 100000) score += 1.5;
    else if (video.viewCount > 10000) score += 1;
    else if (video.viewCount > 1000) score += 0.5;
  }

  // Like count bonus (max +1)
  if (video.likeCount) {
    if (video.likeCount > 50000) score += 1;
    else if (video.likeCount > 10000) score += 0.7;
    else if (video.likeCount > 1000) score += 0.4;
  }

  // Captions bonus (+0.5)
  if (video.hasCaptions) score += 0.5;

  // Status bonus
  if (video.status === 'COMPLETED') score += 1.5;
  else if (video.status === 'RUNNING') score += 0.5;

  return Math.min(10, Math.max(0, score));
}

/**
 * Format date to relative or absolute label
 */
function formatDateLabel(date: Date): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
  const targetDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (targetDate.getTime() === today.getTime()) {
    return '今天';
  }
  if (targetDate.getTime() === yesterday.getTime()) {
    return '昨天';
  }

  // Within this week
  const daysDiff = Math.floor((today.getTime() - targetDate.getTime()) / (24 * 60 * 60 * 1000));
  if (daysDiff < 7) {
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    return weekdays[date.getDay()] ?? '';
  }

  // Format as date
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

/**
 * Get date key for grouping (YYYY-MM-DD)
 */
function getDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// ============================================
// Component
// ============================================

export default function YouTubePage() {
  const [selectedChannel, setSelectedChannel] = useState<string | undefined>(undefined);
  const [selectedStatus, setSelectedStatus] = useState<string | undefined>(undefined);
  const [bookmarked, setBookmarked] = useState<Set<string>>(new Set());
  const [activeSectionId, setActiveSectionId] = useState<string>('');
  const contentRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const {
    data: videosData,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = api.youtube.listVideos.useInfiniteQuery(
    {
      channelId: selectedChannel,
      status: selectedStatus as
        | 'PENDING'
        | 'RUNNING'
        | 'COMPLETED'
        | 'FAILED'
        | 'CANCELED'
        | undefined,
      pageSize: 20,
      sortBy: 'publishedAt',
      sortOrder: 'desc',
    },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor,
    }
  );

  // Flatten all pages into a single array
  const videos = useMemo(() => {
    if (!videosData) return [];
    return videosData.pages.flatMap((page) => page.items);
  }, [videosData]);

  // Group videos by date
  const videosByDate = useMemo(() => {
    const groups = new Map<string, typeof videos>();

    for (const video of videos) {
      const date = video.publishedAt ? new Date(video.publishedAt) : new Date();
      const dateKey = getDateKey(date);

      if (!groups.has(dateKey)) {
        groups.set(dateKey, []);
      }
      groups.get(dateKey)!.push(video);
    }

    // Sort by date descending
    return Array.from(groups.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dateKey, items]) => ({
        dateKey,
        label: formatDateLabel(new Date(dateKey)),
        videos: items,
      }));
  }, [videos]);

  // Calculate time sections for scrubber
  const timeSections = useMemo((): TimeSection[] => {
    const sections: TimeSection[] = [];
    let offset = 0;

    for (const group of videosByDate) {
      sections.push({
        id: group.dateKey,
        label: group.label,
        offset,
      });
      // Estimate height: header (40px) + videos (200px each) + gap
      offset += 40 + group.videos.length * 220;
    }

    return sections;
  }, [videosByDate]);

  const { data: channels } = api.youtube.listChannels.useQuery({
    pageSize: 50,
    isActive: true,
  });

  const { data: stats } = api.youtube.getStats.useQuery();

  // Infinite scroll: load more when approaching bottom
  useEffect(() => {
    if (!hasNextPage || isFetchingNextPage) return;

    const handleScroll = () => {
      const scrollY = window.scrollY;
      const windowHeight = window.innerHeight;
      const documentHeight = document.documentElement.scrollHeight;

      // Load more when 500px from bottom
      if (scrollY + windowHeight >= documentHeight - 500) {
        fetchNextPage();
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Register section refs for scrubber
  const setSectionRef = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) {
      sectionRefs.current.set(id, el);
    } else {
      sectionRefs.current.delete(id);
    }
  }, []);

  const toggleBookmark = (id: string) => {
    setBookmarked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleShare = (videoId: string, title: string) => {
    const url = `${window.location.origin}/youtube/${videoId}`;
    if (navigator.share) {
      void navigator.share({ title, url });
    } else {
      void navigator.clipboard.writeText(url);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a]">
      {/* Chronological Scrubber */}
      {videos.length > 0 && (
        <ChronologicalScrubber
          sections={timeSections}
          activeSectionId={activeSectionId}
          onSectionChange={setActiveSectionId}
        />
      )}

      {/* Content */}
      <div ref={contentRef} className="mx-auto max-w-5xl px-6 py-8 pr-16">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-white">YouTube 视频分析</h1>
            <p className="mt-2 text-zinc-400">AI 驱动的视频内容翻译与摘要</p>
          </div>
          <Link
            href="/youtube/channels"
            className="rounded-lg bg-red-600 px-4 py-2 text-white transition-colors hover:bg-red-700"
          >
            管理频道
          </Link>
        </div>

        {/* Stats */}
        {stats && (
          <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-xl border border-zinc-800/50 bg-zinc-900/60 p-4 backdrop-blur-sm">
              <div className="text-2xl font-bold text-white">{stats.totalVideos}</div>
              <div className="text-sm text-zinc-500">视频总数</div>
            </div>
            <div className="rounded-xl border border-zinc-800/50 bg-zinc-900/60 p-4 backdrop-blur-sm">
              <div className="text-2xl font-bold text-emerald-500">{stats.processedVideos}</div>
              <div className="text-sm text-zinc-500">已处理</div>
            </div>
            <div className="rounded-xl border border-zinc-800/50 bg-zinc-900/60 p-4 backdrop-blur-sm">
              <div className="text-2xl font-bold text-amber-500">{stats.pendingVideos}</div>
              <div className="text-sm text-zinc-500">待处理</div>
            </div>
            <div className="rounded-xl border border-zinc-800/50 bg-zinc-900/60 p-4 backdrop-blur-sm">
              <div className="text-2xl font-bold text-blue-500">{stats.runningJobs}</div>
              <div className="text-sm text-zinc-500">处理中</div>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="mb-6 flex flex-wrap gap-4">
          <ChannelFilter
            channels={channels?.items ?? []}
            value={selectedChannel}
            onChange={setSelectedChannel}
          />
          <StatusFilter value={selectedStatus} onChange={setSelectedStatus} />
        </div>

        {/* Video List */}
        {isLoading ? (
          <div className="space-y-4">
            {['skeleton-1', 'skeleton-2', 'skeleton-3'].map((key) => (
              <div key={key} className="h-48 animate-pulse rounded-2xl bg-zinc-800/50" />
            ))}
          </div>
        ) : videos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800/50 bg-zinc-900/60 py-16 text-center backdrop-blur-sm">
            <div className="mb-4 text-6xl">📺</div>
            <h3 className="mb-2 text-xl font-semibold text-white">暂无视频</h3>
            <p className="text-zinc-500">添加频道并同步视频以开始分析</p>
            <Link
              href="/youtube/channels"
              className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-white transition-colors hover:bg-red-700"
            >
              添加频道
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
            {videosByDate.map((group) => (
              <div
                key={group.dateKey}
                ref={(el) => setSectionRef(group.dateKey, el)}
                data-section-id={group.dateKey}
              >
                {/* Date Header */}
                <div className="mb-4 flex items-center gap-3">
                  <h2 className="text-lg font-semibold text-zinc-300">{group.label}</h2>
                  <div className="h-px flex-1 bg-gradient-to-r from-zinc-700/50 to-transparent" />
                  <span className="text-sm text-zinc-500">{group.videos.length} 个视频</span>
                </div>

                {/* Videos in this date group */}
                <div className="space-y-4">
                  {group.videos.map((video, videoIndex) => {
                    // Use keyPoints if available, otherwise generate placeholders
                    const takeaways: [string, string, string] =
                      video.keyPoints && video.keyPoints.length >= 3
                        ? [video.keyPoints[0]!, video.keyPoints[1]!, video.keyPoints[2]!]
                        : generatePlaceholderTakeaways(video);

                    // Determine tags based on status
                    const tags: string[] = [];
                    if (video.status === 'COMPLETED') tags.push('已分析');
                    else if (video.status === 'RUNNING') tags.push('分析中');
                    else if (video.status === 'PENDING') tags.push('待分析');
                    else if (video.status === 'FAILED') tags.push('失败');
                    if (video.hasCaptions) tags.push('有字幕');

                    return (
                      <VideoNewsCard
                        key={`${video.id}-${videoIndex}`}
                        id={video.id}
                        title={video.titleCn ?? video.title}
                        thumbnailUrl={video.thumbnailUrl ?? ''}
                        sourceName={video.channelName ?? 'Unknown Channel'}
                        sourceIconUrl={video.channelThumbnailUrl ?? undefined}
                        duration={video.duration ?? 0}
                        publishedAt={video.publishedAt ?? new Date()}
                        takeaways={takeaways}
                        signalScore={calculateSignalScore(video)}
                        tags={tags}
                        isBookmarked={bookmarked.has(video.id)}
                        onBookmark={() => toggleBookmark(video.id)}
                        onShare={() => handleShare(video.id, video.titleCn ?? video.title)}
                      />
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Loading indicator */}
            {isFetchingNextPage && (
              <div className="flex justify-center py-8">
                <div className="flex items-center gap-3 text-zinc-400">
                  <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24">
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  <span>加载更多...</span>
                </div>
              </div>
            )}

            {/* End of list */}
            {!hasNextPage && videos.length > 0 && (
              <div className="py-8 text-center">
                <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/50 px-4 py-2 text-sm text-zinc-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-600" />
                  已加载全部 {videos.length} 个视频
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
