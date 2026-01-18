/**
 * Twitter Zod Schemas
 * Feature: Twitter Hot Tweets Integration
 *
 * Input validation schemas for Twitter tRPC router
 */

import { z } from 'zod';

// ============================================
// Tweet List Schemas
// ============================================

/**
 * List tweets input with cursor-based pagination
 */
export const listTweetsInputSchema = z.object({
  cursor: z.string().optional(),
  pageSize: z.number().int().min(10).max(50).default(20),
  sortBy: z.enum(['hotRank', 'tweetedAt', 'likeCount']).default('hotRank'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

/**
 * Search tweets input
 */
export const searchTweetsInputSchema = z.object({
  keyword: z
    .string()
    .max(100)
    .regex(/^[a-zA-Z0-9\u4e00-\u9fa5\s\-_.@#]*$/, 'Invalid characters in search keyword')
    .optional(),
  username: z.string().max(50).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  page: z.number().int().min(1).max(100).default(1),
  pageSize: z.number().int().min(10).max(50).default(20),
});

/**
 * Get tweet detail input
 */
export const getTweetDetailInputSchema = z.object({
  id: z.string().min(1),
});

// ============================================
// Settings Schemas
// ============================================

/**
 * Update Twitter settings input
 */
export const updateSettingsInputSchema = z.object({
  targetUsername: z
    .string()
    .max(100)
    .regex(/^[a-zA-Z0-9_]*$/, 'Invalid Twitter username format')
    .optional()
    .nullable(),
  maxFollowings: z.number().int().min(1).max(100).default(50),
  tweetsPerUser: z.number().int().min(1).max(20).default(5),
  syncEnabled: z.boolean().default(false),
  syncHour: z.number().int().min(0).max(23).default(8),
  syncMinute: z.number().int().min(0).max(59).default(0),
  enableTranslation: z.boolean().default(true),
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
});

// ============================================
// Output Types
// ============================================

/**
 * Tweet list item output
 */
export interface TweetListItem {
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
  fetchedAt: Date;
  author: {
    id: string;
    twitterId: string;
    username: string;
    displayName: string;
    profileImageUrl: string | null;
  };
}

/**
 * Tweet detail output
 */
export interface TweetDetailOutput extends TweetListItem {
  author: {
    id: string;
    twitterId: string;
    username: string;
    displayName: string;
    profileImageUrl: string | null;
    description: string | null;
    followersCount: number;
    followingCount: number;
  };
}

/**
 * Twitter settings output
 */
export interface TwitterSettingsOutput {
  id: string;
  targetUsername: string | null;
  maxFollowings: number;
  tweetsPerUser: number;
  syncEnabled: boolean;
  syncHour: number;
  syncMinute: number;
  enableTranslation: boolean;
  lastFetchedAt: Date | null;
  nextScheduledAt: Date | null;
}

/**
 * Twitter stats output
 */
export interface TwitterStatsOutput {
  totalTweets: number;
  totalUsers: number;
  todayTweets: number;
  lastFetchedAt: Date | null;
}

/**
 * Twitter progress event
 */
export interface TwitterProgressEventOutput {
  id: string;
  jobId: string;
  userId: string;
  type: string;
  step: {
    name: string;
    current: number;
    total: number;
    status: string;
  };
  message: string;
  detail?: {
    username?: string;
    tweetId?: string;
    success?: boolean;
    error?: string;
    duration?: number;
  };
  timestamp: Date;
}

// ============================================
// Type Exports
// ============================================

export type ListTweetsInput = z.infer<typeof listTweetsInputSchema>;
export type SearchTweetsInput = z.infer<typeof searchTweetsInputSchema>;
export type GetTweetDetailInput = z.infer<typeof getTweetDetailInputSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsInputSchema>;
export type SubscribeProgressInput = z.infer<typeof subscribeProgressInputSchema>;
export type GetProgressHistoryInput = z.infer<typeof getProgressHistoryInputSchema>;
