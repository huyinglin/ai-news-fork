/**
 * GitHub Trending Zod Schemas
 *
 * Feature: 007-github-trending
 * Date: 2026-01-08
 *
 * Based on: docs/007-github-trending/design.md
 */

import { z } from 'zod';

// ============================================
// Enum Schemas
// ============================================

/**
 * Date range enum
 */
export const trendingDateRangeSchema = z.enum(['DAILY', 'WEEKLY', 'MONTHLY']);

/**
 * Job status enum
 */
export const trendingJobStatusSchema = z.enum(['IN_PROGRESS', 'COMPLETED', 'FAILED']);

/**
 * Progress event type enum
 */
export const trendingProgressEventTypeSchema = z.enum([
  'STARTED',
  'FETCHING_REPOS',
  'FETCHING_DEVELOPERS',
  'GENERATING_INTRO',
  'SAVING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
]);

/**
 * Progress step status enum
 */
export const trendingProgressStepStatusSchema = z.enum([
  'PENDING',
  'IN_PROGRESS',
  'COMPLETED',
  'FAILED',
]);

// ============================================
// Input Schemas
// ============================================

/**
 * List repos input schema
 */
export const listTrendingReposInputSchema = z.object({
  dateRange: trendingDateRangeSchema.default('DAILY'),
  language: z.string().max(50).optional(),
  cursor: z.string().cuid().optional(),
  pageSize: z.number().int().min(10).max(50).default(25),
});

/**
 * List developers input schema
 */
export const listTrendingDevelopersInputSchema = z.object({
  dateRange: trendingDateRangeSchema.default('DAILY'),
  cursor: z.string().cuid().optional(),
  pageSize: z.number().int().min(10).max(50).default(25),
});

/**
 * Trigger fetch input schema
 */
export const triggerTrendingFetchInputSchema = z.object({
  dateRange: trendingDateRangeSchema.default('DAILY'),
  languages: z.array(z.string().max(50)).max(10).default([]),
  spokenLanguage: z.string().max(10).optional(),
  programmingLanguage: z.string().max(50).optional(),
});

/**
 * Cancel job input schema
 */
export const cancelTrendingJobInputSchema = z.object({
  jobId: z.string().min(1),
});

/**
 * Subscribe to progress input schema
 */
export const subscribeTrendingProgressInputSchema = z.object({
  jobId: z.string().min(1),
  lastEventId: z.string().nullish(),
});

/**
 * Get progress history input schema
 */
export const getTrendingProgressHistoryInputSchema = z.object({
  jobId: z.string().min(1),
});

/**
 * Update settings input schema
 */
export const updateTrendingSettingsInputSchema = z.object({
  languages: z.array(z.string().max(50)).max(20).optional(),
  autoFetchEnabled: z.boolean().optional(),
});

// ============================================
// Output Schemas - Contributor
// ============================================

/**
 * Contributor schema
 */
export const trendingContributorSchema = z.object({
  username: z.string(),
  avatarUrl: z.string(),
  profileUrl: z.string(),
});

// ============================================
// Output Schemas - Repository
// ============================================

/**
 * Language statistics schema
 */
export const languageStatSchema = z.object({
  name: z.string(),
  percentage: z.number(),
  color: z.string(),
  bytes: z.number(),
});

/**
 * Trending repo list item schema
 */
export const trendingRepoItemSchema = z.object({
  id: z.string(),
  repoFullName: z.string(),
  repoUrl: z.string(),
  description: z.string().nullable(),
  descriptionCn: z.string().nullable(),
  language: z.string().nullable(),
  languageColor: z.string().nullable(),
  languages: z.array(languageStatSchema).nullable(),
  stars: z.number(),
  forks: z.number(),
  starsToday: z.number(),
  builtBy: z.array(trendingContributorSchema),
  dateRange: trendingDateRangeSchema,
  rank: z.number(),
  fetchedAt: z.date(),
});

/**
 * List repos output schema
 */
export const listTrendingReposOutputSchema = z.object({
  items: z.array(trendingRepoItemSchema),
  nextCursor: z.string().optional(),
  total: z.number(),
});

// ============================================
// Output Schemas - Developer
// ============================================

/**
 * Trending developer list item schema
 */
export const trendingDeveloperItemSchema = z.object({
  id: z.string(),
  username: z.string(),
  profileUrl: z.string(),
  avatarUrl: z.string().nullable(),
  name: z.string().nullable(),
  introCn: z.string().nullable(),
  sponsorable: z.boolean(),
  popularRepo: z.string().nullable(),
  popularRepoUrl: z.string().nullable(),
  popularRepoDesc: z.string().nullable(),
  dateRange: trendingDateRangeSchema,
  rank: z.number(),
  fetchedAt: z.date(),
});

/**
 * List developers output schema
 */
export const listTrendingDevelopersOutputSchema = z.object({
  items: z.array(trendingDeveloperItemSchema),
  nextCursor: z.string().optional(),
  total: z.number(),
});

// ============================================
// Output Schemas - Job
// ============================================

/**
 * Fetch job status schema
 */
export const trendingJobStatusOutputSchema = z.object({
  id: z.string(),
  status: trendingJobStatusSchema,
  dateRange: trendingDateRangeSchema,
  startedAt: z.date(),
  completedAt: z.date().nullable(),
  repoCount: z.number(),
  devCount: z.number(),
  errorMessage: z.string().nullable(),
  triggeredBy: z.string().nullable(),
});

/**
 * Trigger fetch output schema
 */
export const triggerTrendingFetchOutputSchema = z.object({
  success: z.boolean(),
  jobId: z.string().optional(),
  message: z.string(),
  alreadyRunning: z.boolean().optional(),
});

/**
 * Active job output schema
 */
export const activeTrendingJobOutputSchema = z.object({
  hasActiveJob: z.boolean(),
  job: trendingJobStatusOutputSchema.nullable(),
});

// ============================================
// Output Schemas - Progress
// ============================================

/**
 * Progress step schema
 */
export const trendingProgressStepSchema = z.object({
  name: z.string(),
  current: z.number().int().min(0),
  total: z.number().int().min(0),
  status: trendingProgressStepStatusSchema,
});

/**
 * Progress detail schema
 */
export const trendingProgressDetailSchema = z
  .object({
    item: z.string().optional(),
    success: z.boolean().optional(),
    error: z.string().optional(),
    duration: z.number().optional(),
  })
  .optional();

/**
 * Progress event schema
 */
export const trendingProgressEventSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  userId: z.string(),
  type: trendingProgressEventTypeSchema,
  step: trendingProgressStepSchema,
  message: z.string(),
  detail: trendingProgressDetailSchema,
  timestamp: z.date(),
});

/**
 * Progress history output schema
 */
export const trendingProgressHistoryOutputSchema = z.object({
  events: z.array(trendingProgressEventSchema),
  job: z.object({
    id: z.string(),
    status: trendingJobStatusSchema,
    startedAt: z.date(),
    completedAt: z.date().nullable(),
  }),
});

// ============================================
// Output Schemas - Settings
// ============================================

/**
 * Global settings schema
 */
export const trendingGlobalSettingsSchema = z.object({
  languages: z.array(z.string()),
  autoFetchEnabled: z.boolean(),
  lastFetchedAt: z.date().nullable(),
  nextScheduledAt: z.date().nullable(),
});

// ============================================
// Output Schemas - Stats
// ============================================

/**
 * Stats output schema
 */
export const trendingStatsOutputSchema = z.object({
  totalRepos: z.number(),
  totalDevelopers: z.number(),
  totalJobs: z.number(),
  lastFetchedAt: z.date().nullable(),
  topLanguages: z.array(
    z.object({
      language: z.string(),
      count: z.number(),
    })
  ),
});

// ============================================
// Type Exports
// ============================================

export type TrendingDateRange = z.infer<typeof trendingDateRangeSchema>;
export type TrendingJobStatus = z.infer<typeof trendingJobStatusSchema>;
export type TrendingProgressEventType = z.infer<typeof trendingProgressEventTypeSchema>;
export type TrendingProgressStepStatus = z.infer<typeof trendingProgressStepStatusSchema>;

export type ListTrendingReposInput = z.infer<typeof listTrendingReposInputSchema>;
export type ListTrendingDevelopersInput = z.infer<typeof listTrendingDevelopersInputSchema>;
export type TriggerTrendingFetchInput = z.infer<typeof triggerTrendingFetchInputSchema>;
export type CancelTrendingJobInput = z.infer<typeof cancelTrendingJobInputSchema>;
export type SubscribeTrendingProgressInput = z.infer<typeof subscribeTrendingProgressInputSchema>;
export type GetTrendingProgressHistoryInput = z.infer<typeof getTrendingProgressHistoryInputSchema>;
export type UpdateTrendingSettingsInput = z.infer<typeof updateTrendingSettingsInputSchema>;

export type TrendingContributor = z.infer<typeof trendingContributorSchema>;
export type LanguageStat = z.infer<typeof languageStatSchema>;
export type TrendingRepoItem = z.infer<typeof trendingRepoItemSchema>;
export type ListTrendingReposOutput = z.infer<typeof listTrendingReposOutputSchema>;
export type TrendingDeveloperItem = z.infer<typeof trendingDeveloperItemSchema>;
export type ListTrendingDevelopersOutput = z.infer<typeof listTrendingDevelopersOutputSchema>;

export type TrendingJobStatusOutput = z.infer<typeof trendingJobStatusOutputSchema>;
export type TriggerTrendingFetchOutput = z.infer<typeof triggerTrendingFetchOutputSchema>;
export type ActiveTrendingJobOutput = z.infer<typeof activeTrendingJobOutputSchema>;

export type TrendingProgressStep = z.infer<typeof trendingProgressStepSchema>;
export type TrendingProgressDetail = z.infer<typeof trendingProgressDetailSchema>;
export type TrendingProgressEvent = z.infer<typeof trendingProgressEventSchema>;
export type TrendingProgressHistoryOutput = z.infer<typeof trendingProgressHistoryOutputSchema>;

export type TrendingGlobalSettings = z.infer<typeof trendingGlobalSettingsSchema>;
export type TrendingStatsOutput = z.infer<typeof trendingStatsOutputSchema>;
