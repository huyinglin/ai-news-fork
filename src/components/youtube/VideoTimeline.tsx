/**
 * Rich Video Timeline Component
 * Feature: 009-youtube-analysis
 *
 * A modern, visually rich timeline for video navigation with:
 * - Dynamic progress line with glow effects
 * - Card-based timeline nodes with multiple states
 * - Smooth Framer Motion animations
 * - Interactive seek functionality
 */

'use client';

import { motion } from 'framer-motion';
import { Play } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import type { VideoHotspot } from '~/temporal/interfaces/youtube';

interface VideoTimelineProps {
  hotspots: VideoHotspot[];
  currentTime: number;
  totalDuration?: number;
  onSeek: (seconds: number) => void;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// Type-based accent colors
const typeColors: Record<string, { primary: string; glow: string }> = {
  key_point: { primary: '#3B82F6', glow: 'rgba(59, 130, 246, 0.5)' },
  topic_change: { primary: '#8B5CF6', glow: 'rgba(139, 92, 246, 0.5)' },
  conclusion: { primary: '#10B981', glow: 'rgba(16, 185, 129, 0.5)' },
  highlight: { primary: '#F59E0B', glow: 'rgba(245, 158, 11, 0.5)' },
};

const defaultColor = typeColors.key_point!;

export function VideoTimeline({
  hotspots,
  currentTime,
  totalDuration,
  onSeek,
}: VideoTimelineProps) {
  const sortedHotspots = useMemo(
    () => [...hotspots].sort((a, b) => a.startTime - b.startTime),
    [hotspots]
  );

  // Calculate which hotspot is currently active
  const activeIndex = useMemo(() => {
    for (let i = sortedHotspots.length - 1; i >= 0; i--) {
      if (currentTime >= sortedHotspots[i]!.startTime) {
        return i;
      }
    }
    return -1;
  }, [sortedHotspots, currentTime]);

  // Calculate progress percentage for the line
  const progressPercent = useMemo(() => {
    if (sortedHotspots.length === 0) return 0;
    const lastHotspot = sortedHotspots[sortedHotspots.length - 1]!;
    const maxTime = totalDuration ?? lastHotspot.startTime + (lastHotspot.duration ?? 60);
    return Math.min(100, (currentTime / maxTime) * 100);
  }, [sortedHotspots, currentTime, totalDuration]);

  const handleSeek = useCallback(
    (hotspot: VideoHotspot) => {
      onSeek(hotspot.startTime);
    },
    [onSeek]
  );

  if (hotspots.length === 0) return null;

  return (
    <div className="mt-6 rounded-2xl border border-white/[0.06] bg-gradient-to-b from-zinc-900/80 to-zinc-950/90 p-5 backdrop-blur-xl">
      {/* Header */}
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="relative flex h-9 w-9 items-center justify-center">
            {/* Animated ring */}
            <motion.div
              className="absolute inset-0 rounded-full bg-gradient-to-r from-blue-500 to-violet-500 opacity-20"
              animate={{ scale: [1, 1.2, 1], opacity: [0.2, 0.1, 0.2] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            />
            <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-violet-600">
              <Play className="h-4 w-4 fill-white text-white" />
            </div>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">视频导航</h3>
            <p className="text-xs text-zinc-500">{hotspots.length} 个关键时刻</p>
          </div>
        </div>

        {/* Current time badge */}
        <div className="flex items-center gap-2 rounded-full bg-white/[0.05] px-3 py-1.5">
          <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" />
          <span className="font-mono text-xs text-zinc-400">{formatTime(currentTime)}</span>
        </div>
      </div>

      {/* Timeline Container */}
      <div className="relative ml-1">
        {/* Progress Track - Background */}
        <div className="absolute left-[7px] top-0 h-full w-[2px] rounded-full bg-zinc-800" />

        {/* Progress Track - Filled (Animated) */}
        <motion.div
          className="absolute left-[7px] top-0 w-[2px] rounded-full bg-gradient-to-b from-blue-500 via-violet-500 to-blue-500"
          style={{ height: `${progressPercent}%` }}
          initial={{ height: 0 }}
          animate={{ height: `${progressPercent}%` }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        >
          {/* Glow effect on progress line */}
          <div className="absolute inset-0 blur-sm bg-gradient-to-b from-blue-500 via-violet-500 to-blue-500 opacity-60" />
        </motion.div>

        {/* Timeline Items */}
        <div className="relative space-y-2">
          {sortedHotspots.map((hotspot, index) => {
            const isPast = index < activeIndex;
            const isActive = index === activeIndex;
            const colors = typeColors[hotspot.type] ?? defaultColor;

            return (
              <motion.button
                key={hotspot.id}
                onClick={() => handleSeek(hotspot)}
                className="group relative flex w-full cursor-pointer items-start gap-4 text-left"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: index * 0.05 }}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
              >
                {/* Node Marker */}
                <div className="relative z-10 flex-shrink-0 pt-3">
                  {/* Outer glow ring for active */}
                  {isActive && (
                    <motion.div
                      className="absolute -inset-1.5 rounded-full"
                      style={{ backgroundColor: colors.glow }}
                      animate={{ scale: [1, 1.4, 1], opacity: [0.5, 0.2, 0.5] }}
                      transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                    />
                  )}

                  {/* Node dot */}
                  <motion.div
                    className="relative h-4 w-4 rounded-full border-2 transition-all duration-200"
                    style={{
                      borderColor: isPast || isActive ? colors.primary : 'rgb(63, 63, 70)',
                      backgroundColor: isActive
                        ? colors.primary
                        : isPast
                          ? colors.primary
                          : 'rgb(24, 24, 27)',
                    }}
                    animate={isActive ? { scale: [1, 1.1, 1] } : {}}
                    transition={{ duration: 1, repeat: isActive ? Infinity : 0 }}
                  >
                    {/* Inner dot for past/active */}
                    {(isPast || isActive) && (
                      <div
                        className="absolute inset-1 rounded-full"
                        style={{ backgroundColor: isActive ? 'white' : colors.primary }}
                      />
                    )}
                  </motion.div>
                </div>

                {/* Content Card */}
                <motion.div
                  className={`flex-1 rounded-xl border p-3 transition-all duration-200 ${
                    isActive
                      ? 'border-white/10 bg-white/[0.08] shadow-lg'
                      : 'border-transparent bg-white/[0.02] hover:border-white/[0.06] hover:bg-white/[0.05]'
                  }`}
                  style={{
                    boxShadow: isActive ? `0 4px 20px ${colors.glow}` : 'none',
                  }}
                >
                  <div className="flex items-start justify-between gap-3">
                    {/* Left: Time + Content */}
                    <div className="min-w-0 flex-1">
                      {/* Time Badge */}
                      <div className="mb-2 flex items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-xs font-medium transition-colors ${
                            isActive
                              ? 'bg-white/10 text-white'
                              : isPast
                                ? 'bg-zinc-800 text-zinc-400'
                                : 'bg-zinc-800/50 text-zinc-500'
                          }`}
                        >
                          {formatTime(hotspot.startTime)}
                        </span>
                        {isActive && (
                          <span className="text-[10px] font-medium uppercase tracking-wider text-blue-400">
                            正在播放
                          </span>
                        )}
                      </div>

                      {/* Title */}
                      <h4
                        className={`text-sm font-medium leading-snug transition-colors ${
                          isActive
                            ? 'text-white'
                            : isPast
                              ? 'text-zinc-400'
                              : 'text-zinc-300 group-hover:text-white'
                        }`}
                      >
                        {hotspot.title}
                      </h4>

                      {/* Description */}
                      {hotspot.description && (
                        <p
                          className={`mt-1 line-clamp-2 text-xs leading-relaxed transition-colors ${
                            isActive ? 'text-zinc-400' : 'text-zinc-500 group-hover:text-zinc-400'
                          }`}
                        >
                          {hotspot.description}
                        </p>
                      )}
                    </div>

                    {/* Right: Play indicator */}
                    <div
                      className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full transition-all duration-200 ${
                        isActive
                          ? 'bg-white/10 text-white'
                          : 'bg-zinc-800/50 text-zinc-500 opacity-0 group-hover:opacity-100 group-hover:bg-zinc-700 group-hover:text-white'
                      }`}
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </div>
                  </div>

                  {/* Progress bar within active card */}
                  {isActive && hotspot.duration && (
                    <div className="mt-3">
                      <div className="h-1 overflow-hidden rounded-full bg-white/10">
                        <motion.div
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500"
                          initial={{ width: 0 }}
                          animate={{
                            width: `${Math.min(100, ((currentTime - hotspot.startTime) / hotspot.duration) * 100)}%`,
                          }}
                          transition={{ duration: 0.3 }}
                        />
                      </div>
                    </div>
                  )}
                </motion.div>
              </motion.button>
            );
          })}
        </div>

        {/* Current position indicator (pulse) */}
        <motion.div
          className="pointer-events-none absolute left-[3px] z-20 h-3 w-3"
          style={{ top: `${progressPercent}%` }}
          animate={{ y: '-50%' }}
        >
          <motion.div
            className="h-full w-full rounded-full bg-white shadow-lg"
            style={{ boxShadow: '0 0 10px rgba(255,255,255,0.8), 0 0 20px rgba(59,130,246,0.6)' }}
            animate={{ scale: [1, 1.3, 1], opacity: [1, 0.8, 1] }}
            transition={{ duration: 1, repeat: Infinity, ease: 'easeInOut' }}
          />
        </motion.div>
      </div>
    </div>
  );
}

export default VideoTimeline;
