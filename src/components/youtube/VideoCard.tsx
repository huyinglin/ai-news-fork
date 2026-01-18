/**
 * Video Card Component
 * Feature: 009-youtube-analysis
 */

'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { YouTubeVideoOutput } from '~/server/api/schemas/youtube';

interface VideoCardProps {
  video: YouTubeVideoOutput;
  onProcess: () => void;
  isProcessing: boolean;
}

export function VideoCard({ video, onProcess, isProcessing }: VideoCardProps) {
  const statusColors: Record<string, string> = {
    PENDING: 'bg-gray-500',
    RUNNING: 'bg-blue-500 animate-pulse',
    COMPLETED: 'bg-green-500',
    FAILED: 'bg-red-500',
    CANCELED: 'bg-yellow-500',
  };

  const statusText: Record<string, string> = {
    PENDING: '待处理',
    RUNNING: '处理中',
    COMPLETED: '已完成',
    FAILED: '失败',
    CANCELED: '已取消',
  };

  const formatDuration = (seconds: number | null) => {
    if (!seconds) return '';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div className="group overflow-hidden rounded-lg bg-zinc-900 transition-transform hover:scale-[1.02]">
      {/* Thumbnail */}
      <Link href={`/youtube/${video.id}`} className="relative block aspect-video">
        {video.thumbnailUrl ? (
          <Image
            src={video.thumbnailUrl}
            alt={video.title}
            fill
            className="h-full w-full object-cover"
            unoptimized
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-zinc-800 text-4xl">
            📺
          </div>
        )}
        {/* Duration badge */}
        {video.duration && (
          <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs text-white">
            {formatDuration(video.duration)}
          </span>
        )}
        {/* Status badge */}
        <span
          className={`absolute left-2 top-2 rounded px-2 py-0.5 text-xs text-white ${statusColors[video.status] ?? 'bg-gray-500'}`}
        >
          {statusText[video.status] ?? video.status}
        </span>
      </Link>

      {/* Info */}
      <div className="p-4">
        <Link href={`/youtube/${video.id}`}>
          <h3 className="line-clamp-2 font-semibold text-white group-hover:text-red-400">
            {video.titleCn || video.title}
          </h3>
        </Link>

        {video.titleCn && video.title !== video.titleCn && (
          <p className="mt-1 line-clamp-1 text-sm text-gray-500">{video.title}</p>
        )}

        <div className="mt-2 flex flex-wrap gap-2 text-xs text-gray-400">
          {video.viewCount && <span>{video.viewCount.toLocaleString()} 次观看</span>}
          {video.publishedAt && (
            <span>{new Date(video.publishedAt).toLocaleDateString('zh-CN')}</span>
          )}
        </div>

        {/* Actions */}
        <div className="mt-3 flex gap-2">
          {video.status === 'COMPLETED' ? (
            <Link
              href={`/youtube/${video.id}`}
              className="flex-1 rounded bg-green-600/20 py-1.5 text-center text-sm text-green-400 transition-colors hover:bg-green-600/30"
            >
              查看分析
            </Link>
          ) : video.status === 'RUNNING' ? (
            <div className="flex-1 rounded bg-blue-600/20 py-1.5 text-center text-sm text-blue-400">
              处理中...
            </div>
          ) : video.status === 'PENDING' || video.status === 'FAILED' ? (
            <button
              onClick={(e) => {
                e.preventDefault();
                onProcess();
              }}
              disabled={isProcessing}
              className="flex-1 rounded bg-red-600 py-1.5 text-sm text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isProcessing ? '启动中...' : video.status === 'FAILED' ? '重试' : '分析'}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
