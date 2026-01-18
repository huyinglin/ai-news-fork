/**
 * Hacker News TypeScript Interfaces
 *
 * Feature: 005-hackernews-aggregator
 * Date: 2026-01-05
 *
 * Based on: data-model.md, contracts/hackerNews.router.ts
 */

// ============================================
// HN API Response Types
// ============================================

/**
 * Hacker News Story from Firebase API
 * Endpoint: GET /v0/item/{id}.json
 */
export interface HNStoryFromAPI {
  id: number;
  type: 'story' | 'job' | 'poll' | 'comment';
  by: string;
  time: number; // Unix timestamp
  title: string;
  url?: string;
  text?: string; // For text posts (Ask HN, etc.)
  score: number;
  descendants: number; // Comment count
  kids?: number[]; // Comment IDs
  dead?: boolean;
  deleted?: boolean;
}

// ============================================
// Processed Story Types
// ============================================

/**
 * Story after processing (content fetched, summary generated)
 */
export interface ProcessedHNStory {
  hnStoryId: number;
  title: string;
  url: string | null;
  content: string | null;
  summary: string | null;
  hnScore: number;
  commentCount: number;
  author: string;
  hnPublishedAt: Date;
  hotRank: number;
  contentAvailable: boolean;
}

/**
 * Story for LLM ranking (minimal fields)
 */
export interface StoryForRanking {
  id: number;
  title: string;
  summary: string;
  hnScore: number;
}

// ============================================
// Fetch Job Types
// ============================================

/**
 * Input for starting a fetch job
 */
export interface HNFetchJobInput {
  triggeredBy?: string; // User ID who triggered the job
}

/**
 * Result of a completed fetch job
 */
export interface HNFetchJobResult {
  jobId: string;
  status: 'COMPLETED' | 'FAILED';
  itemCount: number;
  errorMessage?: string;
}

/**
 * Job status for polling
 */
export interface HNJobStatusInfo {
  id: string;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  startedAt: Date;
  completedAt: Date | null;
  itemCount: number;
  errorMessage: string | null;
}

// ============================================
// Search and Filter Types
// ============================================

/**
 * Search filters for news queries
 */
export interface HNSearchFilters {
  keyword?: string;
  startDate?: Date;
  endDate?: Date;
  page?: number;
  pageSize?: number;
}

/**
 * List query options
 */
export interface HNListOptions {
  cursor?: string;
  pageSize?: number;
  sortBy?: 'hotRank' | 'fetchedAt' | 'hnScore';
  sortOrder?: 'asc' | 'desc';
}

// ============================================
// Settings Types
// ============================================

/**
 * Fetch frequency options
 */
export type HNFetchFrequency = 'DAILY' | 'EVERY_4H' | 'EVERY_8H';

/**
 * Global settings
 */
export interface HNGlobalSettingsData {
  fetchFrequency: HNFetchFrequency;
  lastFetchedAt: Date | null;
  nextScheduledAt: Date | null;
}

// ============================================
// Activity Result Types
// ============================================

/**
 * Result of startFetchJob activity
 */
export interface StartFetchJobResult {
  jobId: string;
  alreadyRunning: boolean;
}

/**
 * Result of saveStories activity
 */
export interface SaveStoriesResult {
  savedCount: number;
  updatedCount: number;
}

// ============================================
// Error Types
// ============================================

/**
 * Custom error types for non-retryable errors
 */
export class SSRFBlockedError extends Error {
  constructor(url: string) {
    super(`SSRF blocked: ${url}`);
    this.name = 'SSRFBlockedError';
  }
}

export class QuotaExceededError extends Error {
  constructor(message = 'Daily LLM quota exceeded') {
    super(message);
    this.name = 'QuotaExceededError';
  }
}

// ============================================
// Constants
// ============================================

export const HN_API_BASE = 'https://hacker-news.firebaseio.com/v0';

export const HN_CONSTANTS = {
  /** Number of top stories to fetch from HN API */
  TOP_STORIES_TO_FETCH: 20,
  /** Number of stories to save after LLM ranking */
  TOP_STORIES_TO_SAVE: 20,
  /** Timeout for fetching article content (ms) */
  ARTICLE_FETCH_TIMEOUT: 10000,
  /** Max response size for article content (bytes) */
  MAX_RESPONSE_SIZE: 5 * 1024 * 1024, // 5MB
  /** Max concurrent article fetches */
  MAX_CONCURRENT_FETCHES: 5,
  /** Max concurrent story detail fetches */
  MAX_CONCURRENT_STORY_FETCHES: 10,
  /** Max concurrent LLM summary generations */
  MAX_CONCURRENT_SUMMARIES: 10,
  /** Max concurrent LLM translations */
  MAX_CONCURRENT_TRANSLATIONS: 10,
  /** Job timeout (ms) */
  JOB_TIMEOUT: 15 * 60 * 1000, // 15 minutes
  /** Daily LLM call limit */
  DAILY_LLM_CALL_LIMIT: 500,
  /** Total progress steps */
  PROGRESS_TOTAL_STEPS: 7,
} as const;

// ============================================
// Progress Event Types (006-realtime-progress-stream)
// ============================================

/**
 * Progress event types matching Prisma enum
 */
export type HNProgressEventType =
  | 'STARTED'
  | 'FETCHING_IDS'
  | 'FETCHING_DETAILS'
  | 'FETCHING_CONTENT'
  | 'GENERATING_SUMMARY'
  | 'RANKING'
  | 'SAVING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

/**
 * Step status matching Prisma enum
 */
export type HNProgressStepStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

/**
 * Progress step information
 */
export interface HNProgressStep {
  name: string;
  current: number;
  total: number;
  status: HNProgressStepStatus;
}

/**
 * Detailed progress information (for URL-level tracking)
 */
export interface HNProgressDetail {
  url?: string;
  title?: string;
  success?: boolean;
  error?: string;
  duration?: number; // milliseconds
}

/**
 * Complete progress event
 */
export interface HNProgressEvent {
  id: string;
  jobId: string;
  userId: string;
  type: HNProgressEventType;
  step: HNProgressStep;
  message: string;
  detail?: HNProgressDetail;
  timestamp: Date;
}

/**
 * Input for subscribing to progress events
 */
export interface SubscribeProgressInput {
  jobId: string;
  lastEventId?: string | null;
}

/**
 * Frontend progress panel state
 */
export interface ProgressPanelState {
  jobId: string | null;
  status: 'idle' | 'running' | 'completed' | 'failed' | 'cancelled';
  steps: HNProgressStep[];
  events: HNProgressEvent[];
  stats: {
    elapsed: number; // seconds
    success: number;
    failed: number;
    skipped: number;
  };
}

/**
 * Input for publishProgress activity
 */
export interface PublishProgressInput {
  jobId: string;
  userId: string;
  type: HNProgressEventType;
  step: HNProgressStep;
  message: string;
  detail?: HNProgressDetail;
}

/**
 * Progress Activities interface for workflow
 */
export interface HNProgressActivities {
  publishProgress(input: PublishProgressInput): Promise<void>;
}
