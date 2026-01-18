/**
 * arXiv TypeScript Interfaces
 *
 * Feature: arXiv Weekly Hot Papers
 */

// ============================================
// arXiv API Response Types
// ============================================

/**
 * arXiv Paper from API
 */
export interface ArxivPaperFromAPI {
  id: string; // arXiv ID (e.g., "2401.12345")
  title: string;
  authors: string[];
  abstract: string;
  categories: string[];
  published: string; // ISO date string
  updated: string; // ISO date string
  pdfUrl: string;
  arxivUrl: string;
}

// ============================================
// Processed Paper Types
// ============================================

/**
 * Paper after processing (LLM summary generated)
 */
export interface ProcessedArxivPaper {
  arxivId: string;
  title: string;
  titleCn: string | null;
  authors: string[];
  abstract: string;
  abstractCn: string | null;
  conclusions: string | null;
  categories: string[];
  pdfUrl: string;
  arxivUrl: string;
  publishedAt: Date;
  hotRank: number;
}

/**
 * Paper for LLM ranking (minimal fields)
 */
export interface PaperForRanking {
  arxivId: string;
  title: string;
  abstract: string;
  categories: string[];
}

// ============================================
// Fetch Job Types
// ============================================

/**
 * Input for starting a fetch job
 */
export interface ArxivFetchJobInput {
  triggeredBy?: string; // User ID who triggered the job
  categories?: string[]; // arXiv categories to fetch
}

/**
 * Result of a completed fetch job
 */
export interface ArxivFetchJobResult {
  jobId: string;
  status: 'COMPLETED' | 'FAILED';
  itemCount: number;
  errorMessage?: string;
}

/**
 * Job status for polling
 */
export interface ArxivJobStatusInfo {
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
 * Search filters for paper queries
 */
export interface ArxivSearchFilters {
  keyword?: string;
  category?: string;
  startDate?: Date;
  endDate?: Date;
  page?: number;
  pageSize?: number;
}

/**
 * List query options
 */
export interface ArxivListOptions {
  cursor?: string;
  pageSize?: number;
  sortBy?: 'hotRank' | 'fetchedAt' | 'publishedAt';
  sortOrder?: 'asc' | 'desc';
}

// ============================================
// Settings Types
// ============================================

/**
 * Fetch frequency options
 */
export type ArxivFetchFrequency = 'WEEKLY' | 'DAILY';

/**
 * Global settings
 */
export interface ArxivGlobalSettingsData {
  fetchFrequency: ArxivFetchFrequency;
  lastFetchedAt: Date | null;
  nextScheduledAt: Date | null;
  categories: string[];
}

// ============================================
// Activity Result Types
// ============================================

/**
 * Result of startFetchJob activity
 */
export interface StartArxivFetchJobResult {
  jobId: string;
  alreadyRunning: boolean;
}

/**
 * Result of savePapers activity
 */
export interface SavePapersResult {
  savedCount: number;
  updatedCount: number;
}

// ============================================
// Error Types
// ============================================

/**
 * Custom error types for non-retryable errors
 */
export class ArxivAPIError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArxivAPIError';
  }
}

export class ArxivQuotaExceededError extends Error {
  constructor(message = 'Daily LLM quota exceeded') {
    super(message);
    this.name = 'ArxivQuotaExceededError';
  }
}

// ============================================
// Constants
// ============================================

export const ARXIV_API_BASE = 'http://export.arxiv.org/api/query';

export const ARXIV_CONSTANTS = {
  /** Default categories to fetch */
  DEFAULT_CATEGORIES: ['cs.AI', 'cs.LG', 'cs.CL', 'cs.CV'],
  /** Number of papers to fetch initially */
  PAPERS_TO_FETCH: 30,
  /** Number of papers to save after LLM ranking */
  PAPERS_TO_SAVE: 20,
  /** Days to look back for papers */
  DAYS_TO_LOOK_BACK: 7,
  /** Job timeout (ms) */
  JOB_TIMEOUT: 15 * 60 * 1000, // 15 minutes
  /** Daily LLM call limit */
  DAILY_LLM_CALL_LIMIT: 100,
  /** Total progress steps */
  PROGRESS_TOTAL_STEPS: 6,
  /** arXiv API rate limit delay (ms) */
  API_RATE_LIMIT_DELAY: 3000, // 3 seconds between requests
} as const;

// ============================================
// Progress Event Types
// ============================================

/**
 * Progress event types matching Prisma enum
 */
export type ArxivProgressEventType =
  | 'STARTED'
  | 'FETCHING_LIST'
  | 'FETCHING_DETAILS'
  | 'GENERATING_SUMMARY'
  | 'RANKING'
  | 'SAVING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

/**
 * Step status matching Prisma enum
 */
export type ArxivProgressStepStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';

/**
 * Progress step information
 */
export interface ArxivProgressStep {
  name: string;
  current: number;
  total: number;
  status: ArxivProgressStepStatus;
}

/**
 * Detailed progress information
 */
export interface ArxivProgressDetail {
  arxivId?: string;
  title?: string;
  success?: boolean;
  error?: string;
  duration?: number; // milliseconds
}

/**
 * Complete progress event
 */
export interface ArxivProgressEvent {
  id: string;
  jobId: string;
  userId: string;
  type: ArxivProgressEventType;
  step: ArxivProgressStep;
  message: string;
  detail?: ArxivProgressDetail;
  timestamp: Date;
}

/**
 * Input for subscribing to progress events
 */
export interface ArxivSubscribeProgressInput {
  jobId: string;
  lastEventId?: string | null;
}

/**
 * Input for publishProgress activity
 */
export interface ArxivPublishProgressInput {
  jobId: string;
  userId: string;
  type: ArxivProgressEventType;
  step: ArxivProgressStep;
  message: string;
  detail?: ArxivProgressDetail;
}

/**
 * Workflow params
 */
export interface ArxivFetchWorkflowParams {
  userId: string;
  categories?: string[];
}

/**
 * Workflow result
 */
export interface ArxivFetchWorkflowResult {
  success: boolean;
  jobId?: string;
  count?: number;
  reason?: string;
  errorMessage?: string;
}
