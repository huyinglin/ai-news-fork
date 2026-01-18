/**
 * arXiv Zod Schemas
 *
 * Feature: arXiv Weekly Hot Papers
 */

import { z } from 'zod';

// ============================================
// Input Schemas
// ============================================

/**
 * Cursor-based pagination input
 */
export const listPapersInputSchema = z.object({
  cursor: z.string().cuid().optional(),
  pageSize: z.number().int().min(10).max(50).default(20),
  sortBy: z.enum(['hotRank', 'fetchedAt', 'publishedAt']).default('hotRank'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

/**
 * Search input with keyword and date filters
 */
export const searchPapersInputSchema = z.object({
  keyword: z
    .string()
    .max(100)
    .regex(/^[a-zA-Z0-9\u4e00-\u9fa5\s\-_.]*$/, 'Invalid characters in search keyword')
    .optional(),
  category: z.string().max(20).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  page: z.number().int().min(1).max(100).default(1),
  pageSize: z.number().int().min(10).max(50).default(20),
});

/**
 * Get paper detail input
 */
export const getPaperDetailInputSchema = z.object({
  id: z.string().cuid(),
});

/**
 * Update settings input (admin only)
 */
export const updateSettingsInputSchema = z.object({
  fetchFrequency: z.enum(['WEEKLY', 'DAILY']),
  categories: z.array(z.string().max(20)).min(1).max(10).optional(),
});

// ============================================
// Output Schemas
// ============================================

/**
 * Paper list item
 */
export const paperListItemSchema = z.object({
  id: z.string(),
  arxivId: z.string(),
  title: z.string(),
  titleCn: z.string().nullable(),
  authors: z.array(z.string()),
  abstractCn: z.string().nullable(),
  conclusions: z.string().nullable(),
  categories: z.array(z.string()),
  pdfUrl: z.string(),
  arxivUrl: z.string(),
  publishedAt: z.date(),
  fetchedAt: z.date(),
  hotRank: z.number(),
});

/**
 * Paginated paper list response
 */
export const listPapersOutputSchema = z.object({
  items: z.array(paperListItemSchema),
  nextCursor: z.string().optional(),
  total: z.number(),
});

/**
 * Paper detail
 */
export const paperDetailSchema = z.object({
  id: z.string(),
  arxivId: z.string(),
  title: z.string(),
  titleCn: z.string().nullable(),
  authors: z.array(z.string()),
  abstract: z.string(),
  abstractCn: z.string().nullable(),
  conclusions: z.string().nullable(),
  categories: z.array(z.string()),
  pdfUrl: z.string(),
  arxivUrl: z.string(),
  publishedAt: z.date(),
  fetchedAt: z.date(),
  hotRank: z.number(),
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
  fetchFrequency: z.enum(['WEEKLY', 'DAILY']),
  lastFetchedAt: z.date().nullable(),
  nextScheduledAt: z.date().nullable(),
  categories: z.array(z.string()),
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

export type ListPapersInput = z.infer<typeof listPapersInputSchema>;
export type SearchPapersInput = z.infer<typeof searchPapersInputSchema>;
export type GetPaperDetailInput = z.infer<typeof getPaperDetailInputSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsInputSchema>;

export type PaperListItem = z.infer<typeof paperListItemSchema>;
export type ListPapersOutput = z.infer<typeof listPapersOutputSchema>;
export type PaperDetail = z.infer<typeof paperDetailSchema>;
export type FetchJobStatus = z.infer<typeof fetchJobStatusSchema>;
export type GlobalSettings = z.infer<typeof globalSettingsSchema>;
export type TriggerFetchOutput = z.infer<typeof triggerFetchOutputSchema>;

// ============================================
// Progress Event Schemas
// ============================================

/**
 * Progress event type enum
 */
export const arxivProgressEventTypeSchema = z.enum([
  'STARTED',
  'FETCHING_LIST',
  'FETCHING_DETAILS',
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
export const arxivProgressStepStatusSchema = z.enum([
  'PENDING',
  'IN_PROGRESS',
  'COMPLETED',
  'FAILED',
]);

/**
 * Progress step schema
 */
export const arxivProgressStepSchema = z.object({
  name: z.string(),
  current: z.number().int().min(0),
  total: z.number().int().min(0),
  status: arxivProgressStepStatusSchema,
});

/**
 * Progress detail schema
 */
export const arxivProgressDetailSchema = z
  .object({
    arxivId: z.string().optional(),
    title: z.string().optional(),
    success: z.boolean().optional(),
    error: z.string().optional(),
    duration: z.number().optional(),
  })
  .optional();

/**
 * Progress event schema
 */
export const arxivProgressEventSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  userId: z.string(),
  type: arxivProgressEventTypeSchema,
  step: arxivProgressStepSchema,
  message: z.string(),
  detail: arxivProgressDetailSchema,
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
  events: z.array(arxivProgressEventSchema),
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
export type ArxivProgressEventType = z.infer<typeof arxivProgressEventTypeSchema>;
export type ArxivProgressStepStatus = z.infer<typeof arxivProgressStepStatusSchema>;
export type ArxivProgressStep = z.infer<typeof arxivProgressStepSchema>;
export type ArxivProgressDetail = z.infer<typeof arxivProgressDetailSchema>;
export type ArxivProgressEvent = z.infer<typeof arxivProgressEventSchema>;
export type SubscribeProgressInput = z.infer<typeof subscribeProgressInputSchema>;
export type GetProgressHistoryInput = z.infer<typeof getProgressHistoryInputSchema>;
export type ProgressHistoryOutput = z.infer<typeof progressHistoryOutputSchema>;
export type ActiveJobOutput = z.infer<typeof activeJobOutputSchema>;
