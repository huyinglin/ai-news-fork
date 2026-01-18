/**
 * Subscription Source Zod Schemas
 *
 * Feature: Unified Subscription Management
 */

import { z } from 'zod';

// ============================================
// Enums (matching Prisma schema)
// ============================================

export const subscriptionSourceTypeSchema = z.enum([
  'GITHUB_REPO',
  'YOUTUBE_CHANNEL',
  'HACKER_NEWS',
  'ARXIV',
  'RSS_FEED',
]);

export const subscriptionSourceStatusSchema = z.enum([
  'ACTIVE',
  'PAUSED',
  'ERROR',
  'PENDING_SETUP',
]);

export const syncFrequencySchema = z.enum([
  'REALTIME',
  'HOURLY',
  'EVERY_4H',
  'EVERY_8H',
  'DAILY',
  'WEEKLY',
]);

// ============================================
// Input Schemas
// ============================================

/**
 * Detect source type from URL or keyword
 */
export const detectTypeInputSchema = z.object({
  input: z.string().min(1).max(500),
});

/**
 * List sources with optional filters
 */
export const listSourcesInputSchema = z.object({
  cursor: z.string().cuid().optional(),
  pageSize: z.number().int().min(10).max(50).default(20),
  type: subscriptionSourceTypeSchema.optional(),
  status: subscriptionSourceStatusSchema.optional(),
  search: z.string().max(200).optional(),
  sortBy: z.enum(['createdAt', 'name', 'lastSyncAt']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

/**
 * Add a new subscription source
 */
export const addSourceInputSchema = z.object({
  type: subscriptionSourceTypeSchema,
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  sourceUrl: z.string().min(1).max(500),
  sourceId: z.string().max(200).optional(),
  iconUrl: z.string().url().max(500).optional(),
  syncFrequency: syncFrequencySchema.default('DAILY'),
  config: z.record(z.unknown()).optional(),
});

/**
 * Update an existing source
 */
export const updateSourceInputSchema = z.object({
  id: z.string().cuid(),
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  syncFrequency: syncFrequencySchema.optional(),
  config: z.record(z.unknown()).optional(),
});

/**
 * Remove a source
 */
export const removeSourceInputSchema = z.object({
  id: z.string().cuid(),
});

/**
 * Toggle source status (active/paused)
 */
export const toggleStatusInputSchema = z.object({
  id: z.string().cuid(),
  status: z.enum(['ACTIVE', 'PAUSED']),
});

/**
 * Trigger sync for a source
 */
export const triggerSyncInputSchema = z.object({
  sourceId: z.string().cuid(),
});

/**
 * Cancel sync for a source
 */
export const cancelSyncInputSchema = z.object({
  sourceId: z.string().cuid(),
});

/**
 * Get sync status for a source
 */
export const getSyncStatusInputSchema = z.object({
  sourceId: z.string().cuid(),
});

/**
 * Subscribe to sync progress
 */
export const subscribeProgressInputSchema = z.object({
  jobId: z.string().min(1),
  lastEventId: z.string().nullish(),
});

/**
 * Get progress history for a job
 */
export const getProgressHistoryInputSchema = z.object({
  jobId: z.string().min(1),
});

// ============================================
// Output Schemas
// ============================================

/**
 * Detected source type result
 */
export const detectTypeOutputSchema = z.object({
  detectedType: subscriptionSourceTypeSchema,
  confidence: z.number().min(0).max(1),
  extractedInfo: z.object({
    normalizedUrl: z.string().optional(),
    sourceId: z.string().optional(),
    name: z.string().optional(),
    metadata: z.record(z.string()).optional(),
  }),
  reasoning: z.string(),
});

/**
 * Source list item
 */
export const sourceListItemSchema = z.object({
  id: z.string(),
  type: subscriptionSourceTypeSchema,
  status: subscriptionSourceStatusSchema,
  name: z.string(),
  description: z.string().nullable(),
  iconUrl: z.string().nullable(),
  sourceUrl: z.string(),
  sourceId: z.string().nullable(),
  syncFrequency: syncFrequencySchema,
  lastSyncAt: z.date().nullable(),
  nextScheduledAt: z.date().nullable(),
  createdAt: z.date(),
});

/**
 * Paginated source list response
 */
export const listSourcesOutputSchema = z.object({
  items: z.array(sourceListItemSchema),
  nextCursor: z.string().optional(),
  total: z.number(),
});

/**
 * Source detail with config
 */
export const sourceDetailSchema = sourceListItemSchema.extend({
  config: z.record(z.unknown()).nullable(),
  detectedType: subscriptionSourceTypeSchema.nullable(),
  detectionScore: z.number().nullable(),
  updatedAt: z.date(),
});

/**
 * Sync job status
 */
export const syncJobStatusSchema = z.object({
  id: z.string(),
  sourceId: z.string(),
  status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'CANCELLED']),
  startedAt: z.date().nullable(),
  completedAt: z.date().nullable(),
  itemCount: z.number(),
  errorMessage: z.string().nullable(),
});

/**
 * Stats summary
 */
export const statsOutputSchema = z.object({
  totalSources: z.number(),
  byType: z.record(subscriptionSourceTypeSchema, z.number()),
  byStatus: z.record(subscriptionSourceStatusSchema, z.number()),
  lastSyncAt: z.date().nullable(),
  runningJobs: z.number(),
});

/**
 * Trigger sync response
 */
export const triggerSyncOutputSchema = z.object({
  success: z.boolean(),
  jobId: z.string().optional(),
  message: z.string(),
  alreadyRunning: z.boolean().optional(),
});

// ============================================
// Progress Event Schemas
// ============================================

export const progressEventTypeSchema = z.enum([
  'STARTED',
  'FETCHING',
  'PROCESSING',
  'SAVING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
]);

export const progressStepStatusSchema = z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'FAILED']);

export const progressStepSchema = z.object({
  name: z.string(),
  current: z.number().int().min(0),
  total: z.number().int().min(0),
  status: progressStepStatusSchema,
});

export const progressDetailSchema = z
  .object({
    itemId: z.string().optional(),
    title: z.string().optional(),
    success: z.boolean().optional(),
    error: z.string().optional(),
    duration: z.number().optional(),
  })
  .optional();

export const progressEventSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  sourceId: z.string(),
  type: progressEventTypeSchema,
  step: progressStepSchema,
  message: z.string(),
  detail: progressDetailSchema,
  timestamp: z.date(),
});

export const progressHistoryOutputSchema = z.object({
  events: z.array(progressEventSchema),
  job: z.object({
    id: z.string(),
    status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'CANCELLED']),
    startedAt: z.date().nullable(),
    completedAt: z.date().nullable(),
  }),
});

// ============================================
// Type Exports
// ============================================

export type SubscriptionSourceType = z.infer<typeof subscriptionSourceTypeSchema>;
export type SubscriptionSourceStatus = z.infer<typeof subscriptionSourceStatusSchema>;
/** Alias for SubscriptionSourceStatus */
export type SourceStatus = SubscriptionSourceStatus;
export type SyncFrequency = z.infer<typeof syncFrequencySchema>;

export type DetectTypeInput = z.infer<typeof detectTypeInputSchema>;
export type DetectTypeOutput = z.infer<typeof detectTypeOutputSchema>;
export type ListSourcesInput = z.infer<typeof listSourcesInputSchema>;
export type AddSourceInput = z.infer<typeof addSourceInputSchema>;
export type UpdateSourceInput = z.infer<typeof updateSourceInputSchema>;
export type RemoveSourceInput = z.infer<typeof removeSourceInputSchema>;
export type ToggleStatusInput = z.infer<typeof toggleStatusInputSchema>;
export type TriggerSyncInput = z.infer<typeof triggerSyncInputSchema>;

export type SourceListItem = z.infer<typeof sourceListItemSchema>;
export type ListSourcesOutput = z.infer<typeof listSourcesOutputSchema>;
export type SourceDetail = z.infer<typeof sourceDetailSchema>;
export type SyncJobStatus = z.infer<typeof syncJobStatusSchema>;
export type StatsOutput = z.infer<typeof statsOutputSchema>;
export type TriggerSyncOutput = z.infer<typeof triggerSyncOutputSchema>;

export type ProgressEventType = z.infer<typeof progressEventTypeSchema>;
export type ProgressStepStatus = z.infer<typeof progressStepStatusSchema>;
export type ProgressStep = z.infer<typeof progressStepSchema>;
export type ProgressDetail = z.infer<typeof progressDetailSchema>;
export type ProgressEvent = z.infer<typeof progressEventSchema>;
export type ProgressHistoryOutput = z.infer<typeof progressHistoryOutputSchema>;
