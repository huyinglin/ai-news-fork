/**
 * Hacker News Zod Schemas
 *
 * Feature: 005-hackernews-aggregator
 * Date: 2026-01-05
 *
 * Based on: contracts/hackerNews.router.ts
 */

import { z } from 'zod';

// ============================================
// Input Schemas
// ============================================

/**
 * Cursor-based pagination input
 */
export const listNewsInputSchema = z.object({
  cursor: z.string().cuid().optional(),
  pageSize: z.number().int().min(10).max(50).default(20),
  sortBy: z.enum(['hotRank', 'fetchedAt', 'hnScore']).default('hotRank'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

/**
 * Search input with keyword and date filters
 */
export const searchNewsInputSchema = z.object({
  keyword: z
    .string()
    .max(100)
    .regex(/^[a-zA-Z0-9\u4e00-\u9fa5\s\-_.]*$/, 'Invalid characters in search keyword')
    .optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  page: z.number().int().min(1).max(100).default(1),
  pageSize: z.number().int().min(10).max(50).default(20),
});

/**
 * Get news detail input
 */
export const getNewsDetailInputSchema = z.object({
  id: z.string().cuid(),
});

/**
 * Update settings input (admin only)
 */
export const updateSettingsInputSchema = z.object({
  fetchFrequency: z.enum(['DAILY', 'EVERY_4H', 'EVERY_8H']),
});

// ============================================
// Output Schemas
// ============================================

/**
 * News list item
 */
export const newsListItemSchema = z.object({
  id: z.string(),
  hnStoryId: z.number(),
  title: z.string(),
  url: z.string().nullable(),
  summary: z.string().nullable(),
  hnScore: z.number(),
  commentCount: z.number(),
  author: z.string().nullable(),
  hnPublishedAt: z.date(),
  fetchedAt: z.date(),
  hotRank: z.number(),
  contentAvailable: z.boolean(),
});

/**
 * Paginated news list response
 */
export const listNewsOutputSchema = z.object({
  items: z.array(newsListItemSchema),
  nextCursor: z.string().optional(),
  total: z.number(),
});

/**
 * News detail
 */
export const newsDetailSchema = z.object({
  id: z.string(),
  hnStoryId: z.number(),
  title: z.string(),
  url: z.string().nullable(),
  content: z.string().nullable(),
  summary: z.string().nullable(),
  hnScore: z.number(),
  commentCount: z.number(),
  author: z.string().nullable(),
  hnPublishedAt: z.date(),
  fetchedAt: z.date(),
  hotRank: z.number(),
  contentAvailable: z.boolean(),
});

/**
 * Fetch job status
 */
export const fetchJobStatusSchema = z.object({
  id: z.string(),
  status: z.enum(['IN_PROGRESS', 'COMPLETED', 'FAILED']),
  startedAt: z.date(),
  completedAt: z.date().nullable(),
  itemCount: z.number(),
  errorMessage: z.string().nullable(),
});

/**
 * Global settings
 */
export const globalSettingsSchema = z.object({
  fetchFrequency: z.enum(['DAILY', 'EVERY_4H', 'EVERY_8H']),
  lastFetchedAt: z.date().nullable(),
  nextScheduledAt: z.date().nullable(),
});

/**
 * Trigger fetch response
 */
export const triggerFetchOutputSchema = z.object({
  success: z.boolean(),
  jobId: z.string().optional(),
  message: z.string(),
  alreadyRunning: z.boolean().optional(),
});

// ============================================
// Type Exports
// ============================================

export type ListNewsInput = z.infer<typeof listNewsInputSchema>;
export type SearchNewsInput = z.infer<typeof searchNewsInputSchema>;
export type GetNewsDetailInput = z.infer<typeof getNewsDetailInputSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsInputSchema>;

export type NewsListItem = z.infer<typeof newsListItemSchema>;
export type ListNewsOutput = z.infer<typeof listNewsOutputSchema>;
export type NewsDetail = z.infer<typeof newsDetailSchema>;
export type FetchJobStatus = z.infer<typeof fetchJobStatusSchema>;
export type GlobalSettings = z.infer<typeof globalSettingsSchema>;
export type TriggerFetchOutput = z.infer<typeof triggerFetchOutputSchema>;

// ============================================
// Progress Event Schemas (006-realtime-progress-stream)
// ============================================

/**
 * Progress event type enum
 */
export const progressEventTypeSchema = z.enum([
  'STARTED',
  'FETCHING_IDS',
  'FETCHING_DETAILS',
  'FETCHING_CONTENT',
  'GENERATING_SUMMARY',
  'RANKING',
  'SAVING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
]);

/**
 * Progress step status enum
 */
export const progressStepStatusSchema = z.enum(['pending', 'in_progress', 'completed', 'failed']);

/**
 * Progress step schema
 */
export const progressStepSchema = z.object({
  name: z.string(),
  current: z.number().int().min(0),
  total: z.number().int().min(0),
  status: progressStepStatusSchema,
});

/**
 * Progress detail schema (for URL-level tracking)
 */
export const progressDetailSchema = z
  .object({
    url: z.string().optional(),
    title: z.string().optional(),
    success: z.boolean().optional(),
    error: z.string().optional(),
    duration: z.number().optional(),
  })
  .optional();

/**
 * Progress event schema
 */
export const progressEventSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  userId: z.string(),
  type: progressEventTypeSchema,
  step: progressStepSchema,
  message: z.string(),
  detail: progressDetailSchema,
  timestamp: z.date(),
});

/**
 * Subscribe to progress input schema
 */
export const subscribeProgressInputSchema = z.object({
  jobId: z.string().min(1),
  lastEventId: z.string().nullish(),
});

/**
 * Get progress history input schema
 */
export const getProgressHistoryInputSchema = z.object({
  jobId: z.string().min(1),
});

/**
 * Progress history output schema
 */
export const progressHistoryOutputSchema = z.object({
  events: z.array(progressEventSchema),
  job: z.object({
    id: z.string(),
    status: z.enum(['IN_PROGRESS', 'COMPLETED', 'FAILED']),
    startedAt: z.date(),
    completedAt: z.date().nullable(),
  }),
});

/**
 * Active job output schema
 */
export const activeJobOutputSchema = z.object({
  hasActiveJob: z.boolean(),
  job: z
    .object({
      id: z.string(),
      status: z.enum(['IN_PROGRESS', 'COMPLETED', 'FAILED']),
      startedAt: z.date(),
    })
    .nullable(),
});

// Type exports for progress events
export type ProgressEventType = z.infer<typeof progressEventTypeSchema>;
export type ProgressStepStatus = z.infer<typeof progressStepStatusSchema>;
export type ProgressStep = z.infer<typeof progressStepSchema>;
export type ProgressDetail = z.infer<typeof progressDetailSchema>;
export type ProgressEvent = z.infer<typeof progressEventSchema>;
export type SubscribeProgressInput = z.infer<typeof subscribeProgressInputSchema>;
export type GetProgressHistoryInput = z.infer<typeof getProgressHistoryInputSchema>;
export type ProgressHistoryOutput = z.infer<typeof progressHistoryOutputSchema>;
export type ActiveJobOutput = z.infer<typeof activeJobOutputSchema>;
