/**
 * YouTube Video Detail Page
 * Feature: 009-youtube-analysis
 */

'use client';

import Link from 'next/link';
import { use, useCallback, useRef, useState } from 'react';
import {
  ProcessingProgress,
  VideoTimeline,
  YouTubePlayer,
  type YouTubePlayerHandle,
} from '~/components/youtube';
import type { VideoHotspot } from '~/temporal/interfaces/youtube';
import { api } from '~/trpc/react';

/**
 * Filter out non-speech markers from transcript
 * Removes music, applause, sound effect indicators and overlapping speech markers
 */
function filterTranscriptNoise(text: string): string {
  return (
    text
      // Remove Chinese markers: [音乐], [掌声], [铃声], [笑声], [沉默] etc.
      .replace(/\[(?:音乐|掌声|铃声|笑声|沉默|噪音|背景音乐)\]/gi, '')
      // Remove English markers: [Music], [Applause], [Laughter], [Silence] etc.
      .replace(/\[(?:music|applause|laughter|silence|noise|background music)\]/gi, '')
      // Remove overlapping speech markers: >>
      .replace(/>>+\s*/g, '')
      // Remove empty brackets
      .replace(/\[\s*\]/g, '')
      // Clean up multiple spaces
      .replace(/\s{2,}/g, ' ')
      // Clean up multiple newlines
      .replace(/\n{3,}/g, '\n\n')
      // Trim each line
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .join('\n')
  );
}

interface VideoDetailPageProps {
  params: Promise<{ id: string }>;
}

export default function VideoDetailPage({ params }: VideoDetailPageProps) {
  const { id } = use(params);
  const [processingJobId, setProcessingJobId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const playerRef = useRef<YouTubePlayerHandle>(null);

  const { data: video, isLoading, refetch } = api.youtube.getVideo.useQuery({ videoId: id });

  // Handle seeking to a specific time (from timeline)
  const handleSeek = useCallback((seconds: number) => {
    playerRef.current?.seekTo(seconds);
  }, []);

  const processVideo = api.youtube.processVideo.useMutation({
    onSuccess: (result) => {
      if (result.jobId) {
        setProcessingJobId(result.jobId);
      }
    },
  });

  const handleProcess = () => {
    processVideo.mutate({ videoId: id, forceReprocess: true });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] p-8">
        <div className="mx-auto max-w-4xl">
          <div className="h-8 w-48 animate-pulse rounded bg-zinc-800" />
          <div className="mt-8 aspect-video animate-pulse rounded-lg bg-zinc-800" />
          <div className="mt-6 h-32 animate-pulse rounded-lg bg-zinc-800" />
        </div>
      </div>
    );
  }

  if (!video) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a]">
        <div className="text-center">
          <div className="mb-4 text-6xl">404</div>
          <h3 className="mb-2 text-xl font-semibold text-white">视频不存在</h3>
          <Link href="/youtube" className="text-red-500 hover:underline">
            返回列表
          </Link>
        </div>
      </div>
    );
  }

  const statusColors: Record<string, string> = {
    PENDING: 'bg-gray-500',
    RUNNING: 'bg-blue-500',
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

  return (
    <div
      className="youtube-theme relative min-h-[calc(100vh-4rem)]"
      style={{
        background: '#0a0a0a',
        marginLeft: '-1rem',
        marginRight: '-1rem',
        marginTop: '-1.5rem',
        marginBottom: '-1.5rem',
        paddingLeft: '1rem',
        paddingRight: '1rem',
        paddingTop: '3rem',
        paddingBottom: '3rem',
      }}
    >
      {/* Ambient glow effect */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(239, 68, 68, 0.08), transparent)',
          zIndex: 0,
        }}
      />

      <div className="relative z-10 mx-auto max-w-4xl">
        {/* Breadcrumb */}
        <div className="mb-6">
          <Link href="/youtube" className="text-gray-400 hover:text-white">
            ← 返回视频列表
          </Link>
        </div>

        {/* Video Player with IFrame API */}
        <div className="mb-6">
          <YouTubePlayer
            ref={playerRef}
            videoId={video.youtubeVideoId}
            onTimeUpdate={setCurrentTime}
          />
        </div>

        {/* Video Timeline (if hotspots available) */}
        {video.status === 'COMPLETED' &&
          video.hotspots &&
          Array.isArray(video.hotspots) &&
          video.hotspots.length > 0 && (
            <VideoTimeline
              hotspots={video.hotspots as unknown as VideoHotspot[]}
              currentTime={currentTime}
              onSeek={handleSeek}
            />
          )}

        {/* Video Info */}
        <div className="mb-6 rounded-lg bg-zinc-900 p-6">
          <div className="mb-4 flex items-start justify-between">
            <div className="flex-1">
              <h1 className="text-2xl font-bold text-white">{video.title}</h1>
              {video.titleCn && <p className="mt-1 text-lg text-gray-300">{video.titleCn}</p>}
            </div>
            <span
              className={`ml-4 rounded px-2 py-1 text-sm text-white ${statusColors[video.status] ?? 'bg-gray-500'}`}
            >
              {statusText[video.status] ?? video.status}
            </span>
          </div>

          {/* Author/Channel Info */}
          {video.channelName && (
            <div className="mb-4 flex items-center gap-2">
              <span className="text-sm text-gray-500">来源:</span>
              <a
                href={video.channelUrl ?? '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-red-400 transition-colors hover:text-red-300 hover:underline"
              >
                {video.channelName}
              </a>
            </div>
          )}

          <div className="mb-4 flex flex-wrap gap-4 text-sm text-gray-400">
            {video.viewCount && <span>👁 {video.viewCount.toLocaleString()} 次观看</span>}
            {video.likeCount && <span>👍 {video.likeCount.toLocaleString()}</span>}
            {video.duration && (
              <span>
                ⏱ {Math.floor(video.duration / 60)}:{String(video.duration % 60).padStart(2, '0')}
              </span>
            )}
            {video.publishedAt && (
              <span>📅 {new Date(video.publishedAt).toLocaleDateString('zh-CN')}</span>
            )}
            <span className={video.hasCaptions ? 'text-green-400' : 'text-gray-500'}>
              {video.hasCaptions ? '✓ 有字幕' : '✗ 无字幕'}
            </span>
          </div>

          {(video.descriptionCn || video.description) && (
            <p className="whitespace-pre-wrap text-gray-400">
              {video.descriptionCn || video.description}
            </p>
          )}
        </div>

        {/* Processing Progress */}
        {processingJobId && (
          <ProcessingProgress
            jobId={processingJobId}
            onComplete={() => {
              setProcessingJobId(null);
              void refetch();
            }}
          />
        )}

        {/* Process Button */}
        {video.status !== 'RUNNING' && (
          <div className="mb-6">
            <button
              onClick={handleProcess}
              disabled={processVideo.isPending}
              className="w-full rounded-lg bg-red-600 px-6 py-3 font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {processVideo.isPending
                ? '启动中...'
                : video.status === 'COMPLETED'
                  ? '重新分析'
                  : '开始分析'}
            </button>
          </div>
        )}

        {/* Analysis Results */}
        {video.status === 'COMPLETED' && (
          <div className="space-y-6">
            {/* Summary */}
            {video.summaryCn && (
              <div className="rounded-lg bg-zinc-900 p-6">
                <h2 className="mb-4 text-xl font-semibold text-white">📝 视频摘要</h2>
                <p className="whitespace-pre-wrap leading-relaxed text-gray-300">
                  {video.summaryCn}
                </p>
              </div>
            )}

            {/* Key Points */}
            {video.keyPoints && Array.isArray(video.keyPoints) && video.keyPoints.length > 0 && (
              <div className="rounded-lg bg-zinc-900 p-6">
                <h2 className="mb-4 text-xl font-semibold text-white">🎯 关键要点</h2>
                <ul className="space-y-2">
                  {(video.keyPoints as string[]).map((point: string, index: number) => (
                    <li key={index} className="flex items-start text-gray-300">
                      <span className="mr-3 text-red-500">•</span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Transcript */}
            {video.transcriptCn && (
              <details className="rounded-lg bg-zinc-900 p-6">
                <summary className="cursor-pointer text-xl font-semibold text-white">
                  📄 中文转录 {video.usedCaptions ? '(字幕)' : '(语音识别)'}
                </summary>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-gray-400">
                  {filterTranscriptNoise(video.transcriptCn)}
                </p>
              </details>
            )}

            {video.transcript && (
              <details className="rounded-lg bg-zinc-900 p-6">
                <summary className="cursor-pointer text-xl font-semibold text-white">
                  📄 原文转录
                </summary>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-gray-400">
                  {filterTranscriptNoise(video.transcript)}
                </p>
              </details>
            )}
          </div>
        )}

        {/* Failed State */}
        {video.status === 'FAILED' && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-6">
            <h2 className="mb-2 text-xl font-semibold text-red-400">处理失败</h2>
            <p className="text-gray-400">视频分析过程中出现错误，请重试或检查视频是否可访问。</p>
          </div>
        )}
      </div>
    </div>
  );
}
