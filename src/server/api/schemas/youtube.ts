/**
 * YouTube Zod Schemas
 * Feature: 009-youtube-analysis
 *
 * Input validation schemas for YouTube tRPC router
 */

import { z } from 'zod';

// ============================================
// Channel Management Schemas
// ============================================

/**
 * Add channel input
 */
export const addChannelInputSchema = z.object({
  /** YouTube channel URL or ID (UCxxxx or @handle) */
  channelIdOrUrl: z.string().min(1, '请输入频道 ID 或 URL'),
});

/**
 * List channels input
 */
export const listChannelsInputSchema = z.object({
  cursor: z.string().optional(),
  pageSize: z.number().int().min(1).max(50).default(20),
  isActive: z.boolean().optional(),
});

/**
 * Remove channel input
 */
export const removeChannelInputSchema = z.object({
  channelId: z.string().min(1),
});

/**
 * Sync channel input
 */
export const syncChannelInputSchema = z.object({
  channelId: z.string().min(1),
  maxVideos: z.number().int().min(1).max(50).default(10),
});

// ============================================
// Video Schemas
// ============================================

/**
 * List videos input
 */
export const listVideosInputSchema = z.object({
  channelId: z.string().optional(),
  status: z.enum(['PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELED']).optional(),
  cursor: z.string().optional(),
  pageSize: z.number().int().min(1).max(50).default(20),
  sortBy: z.enum(['publishedAt', 'viewCount', 'updatedAt']).default('publishedAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

/**
 * Get video input
 */
export const getVideoInputSchema = z.object({
  videoId: z.string().min(1),
});

/**
 * Process video input
 */
export const processVideoInputSchema = z.object({
  videoId: z.string().min(1),
  forceReprocess: z.boolean().default(false),
});

/**
 * Cancel processing input
 */
export const cancelProcessingInputSchema = z.object({
  jobId: z.string().min(1),
});

// ============================================
// Progress Subscription Schemas
// ============================================

/**
 * Subscribe to progress input
 */
export const subscribeProgressInputSchema = z.object({
  jobId: z.string().min(1),
  lastEventId: z.string().optional(),
});

/**
 * Get progress history input
 */
export const getProgressHistoryInputSchema = z.object({
  jobId: z.string().min(1),
  limit: z.number().int().min(1).max(100).default(50),
});

// ============================================
// Settings Schemas
// ============================================

/**
 * Update settings input
 */
export const updateSettingsInputSchema = z.object({
  autoFetchEnabled: z.boolean().optional(),
  syncHour: z.number().int().min(0).max(23).optional(),
  syncTimezone: z.string().optional(),
  maxVideoDuration: z.number().int().min(60).max(43200).optional(), // Max 12 hours
  maxVideosPerChannelPerDay: z.number().int().min(1).max(50).optional(),
  maxConcurrentJobs: z.number().int().min(1).max(10).optional(),
  maxVideosPerSync: z.number().int().min(1).max(50).optional(),
  preferCaptions: z.boolean().optional(),
  skipProcessingIfNoCaptions: z.boolean().optional(),
  autoProcessNewVideos: z.boolean().optional(),
});

// ============================================
// Progress Event Types (for SSE)
// ============================================

/**
 * Progress event type
 */
export interface YouTubeProgressEvent {
  id: string;
  jobId: string;
  userId: string;
  step: string;
  stepStatus: string;
  stepName: string;
  stepCurrent: number;
  stepTotal: number;
  message: string;
  detail?: {
    url?: string;
    duration?: number;
    error?: string;
    progress?: number;
  };
  timestamp: Date;
}

// ============================================
// Output Types
// ============================================

export type YouTubeChannelOutput = {
  id: string;
  channelId: string;
  channelName: string;
  channelUrl: string;
  thumbnailUrl: string | null;
  description: string | null;
  subscriberCount: number | null;
  videoCount: number | null;
  isActive: boolean;
  lastSyncAt: Date | null;
  createdAt: Date;
};

export type YouTubeVideoOutput = {
  id: string;
  youtubeVideoId: string;
  title: string;
  titleCn: string | null;
  description: string | null;
  thumbnailUrl: string | null;
  duration: number | null;
  publishedAt: Date | null;
  viewCount: number | null;
  likeCount: number | null;
  status: string;
  hasCaptions: boolean;
  channelId: string;
  channelName?: string;
  channelThumbnailUrl?: string | null;
  keyPoints?: string[] | null;
  summaryCn?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type YouTubeVideoDetailOutput = YouTubeVideoOutput & {
  transcript: string | null;
  transcriptCn: string | null;
  summaryCn: string | null;
  keyPoints: string[] | null;
  usedCaptions: boolean;
  processingCost: number | null;
  apiCallCount: number;
};

export type YouTubeSettingsOutput = {
  autoFetchEnabled: boolean;
  syncHour: number;
  syncTimezone: string;
  lastSyncAt: Date | null;
  nextScheduledAt: Date | null;
  maxVideoDuration: number;
  maxVideosPerChannelPerDay: number;
  maxConcurrentJobs: number;
  maxVideosPerSync: number;
  preferCaptions: boolean;
  skipProcessingIfNoCaptions: boolean;
  autoProcessNewVideos: boolean;
};

export type YouTubeStatsOutput = {
  totalChannels: number;
  activeChannels: number;
  totalVideos: number;
  processedVideos: number;
  pendingVideos: number;
  failedVideos: number;
  runningJobs: number;
};
