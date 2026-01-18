/**
 * GitHub Trending TypeScript Interfaces
 *
 * Feature: 007-github-trending
 * Date: 2026-01-08
 *
 * Based on: docs/007-github-trending/design.md
 */

// ============================================
// Enums (matching Prisma)
// ============================================

export type TrendingJobStatus = 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';

export type TrendingDateRange = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export type TrendingProgressEventType =
  | 'STARTED'
  | 'FETCHING_REPOS'
  | 'FETCHING_DEVELOPERS'
  | 'GENERATING_INTRO'
  | 'FETCHING_LANGUAGES'
  | 'SAVING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type TrendingProgressStepStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';

// ============================================
// Contributor Type
// ============================================

/**
 * Repository contributor information
 */
export interface TrendingContributor {
  username: string;
  avatarUrl: string;
  profileUrl: string;
}

// ============================================
// Trending Data Types
// ============================================

/**
 * Raw repository data from GitHub Trending page
 */
export interface TrendingRepoData {
  repoFullName: string; // e.g., "facebook/react"
  repoUrl: string;
  description: string | null;
  language: string | null;
  languageColor: string | null;
  stars: number;
  forks: number;
  starsToday: number;
  builtBy: TrendingContributor[];
  rank: number;
}

/**
 * Raw developer data from GitHub Trending page
 */
export interface TrendingDeveloperData {
  username: string;
  profileUrl: string;
  avatarUrl: string | null;
  name: string | null;
  sponsorable: boolean;
  popularRepo: string | null;
  popularRepoUrl: string | null;
  popularRepoDesc: string | null;
  rank: number;
}

/**
 * Language statistics for a repository
 */
export interface LanguageStat {
  name: string;
  percentage: number;
  color: string;
  bytes: number;
}

/**
 * Repository with LLM-generated Chinese intro and language stats
 */
export interface EnrichedTrendingRepo extends TrendingRepoData {
  descriptionCn: string | null;
  languages: LanguageStat[] | null;
}

/**
 * Developer with LLM-generated Chinese intro
 */
export interface EnrichedTrendingDeveloper extends TrendingDeveloperData {
  introCn: string | null;
}

// ============================================
// Fetch Parameters and Results
// ============================================

/**
 * Parameters for triggering a trending fetch
 */
export interface TrendingFetchParams {
  dateRange: TrendingDateRange;
  languages?: string[]; // Empty array means all languages
  spokenLanguage?: string; // e.g., 'zh', 'en'
  programmingLanguage?: string; // e.g., 'javascript', 'python'
  triggeredBy?: string; // User ID who triggered the job
}

/**
 * Result of a completed fetch job
 */
export interface TrendingFetchResult {
  success: boolean;
  jobId?: string;
  repoCount?: number;
  devCount?: number;
  errorMessage?: string;
  reason?: 'already_running' | 'cancelled' | 'error';
}

// ============================================
// Job Types
// ============================================

/**
 * Result of startTrendingFetchJob activity
 */
export interface StartTrendingFetchJobResult {
  jobId: string;
  alreadyRunning: boolean;
}

/**
 * Job status information
 */
export interface TrendingJobStatusInfo {
  id: string;
  status: TrendingJobStatus;
  dateRange: TrendingDateRange;
  startedAt: Date;
  completedAt: Date | null;
  repoCount: number;
  devCount: number;
  errorMessage: string | null;
  triggeredBy: string | null;
}

// ============================================
// Progress Event Types
// ============================================

/**
 * Progress step information
 */
export interface TrendingProgressStep {
  name: string;
  current: number;
  total: number;
  status: TrendingProgressStepStatus;
}

/**
 * Progress detail information
 */
export interface TrendingProgressDetail {
  item?: string;
  success?: boolean;
  error?: string;
  duration?: number; // milliseconds
}

/**
 * Complete progress event
 */
export interface TrendingProgressEvent {
  id: string;
  jobId: string;
  userId: string;
  type: TrendingProgressEventType;
  step: TrendingProgressStep;
  message: string;
  detail?: TrendingProgressDetail;
  timestamp: Date;
}

/**
 * Input for publishProgress activity
 */
export interface PublishTrendingProgressInput {
  jobId: string;
  userId: string;
  type: TrendingProgressEventType;
  step: TrendingProgressStep;
  message: string;
  detail?: TrendingProgressDetail;
}

/**
 * Input for subscribing to progress events
 */
export interface SubscribeTrendingProgressInput {
  jobId: string;
  lastEventId?: string | null;
}

// ============================================
// Settings Types
// ============================================

/**
 * Global settings data
 */
export interface TrendingGlobalSettingsData {
  languages: string[];
  autoFetchEnabled: boolean;
  lastFetchedAt: Date | null;
  nextScheduledAt: Date | null;
}

// ============================================
// List and Filter Types
// ============================================

/**
 * List repositories input
 */
export interface ListTrendingReposInput {
  dateRange?: TrendingDateRange;
  language?: string;
  cursor?: string;
  pageSize?: number;
}

/**
 * List developers input
 */
export interface ListTrendingDevelopersInput {
  dateRange?: TrendingDateRange;
  cursor?: string;
  pageSize?: number;
}

// ============================================
// Workflow Signal Types
// ============================================

/**
 * Cancel signal name for the workflow
 */
export const CANCEL_TRENDING_SIGNAL = 'cancelTrendingSignal';

// ============================================
// Constants
// ============================================

export const TRENDING_CONSTANTS = {
  /** GitHub Trending base URL */
  GITHUB_TRENDING_BASE_URL: 'https://github.com/trending',
  /** GitHub User Agent for requests */
  GITHUB_USER_AGENT:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  /** Number of repos to fetch */
  REPOS_TO_FETCH: 25,
  /** Number of developers to fetch */
  DEVELOPERS_TO_FETCH: 25,
  /** LLM batch size for generating intros */
  LLM_BATCH_SIZE: 5,
  /** Max retries for HTTP requests */
  MAX_RETRIES: 3,
  /** Base delay for exponential backoff (ms) */
  BASE_RETRY_DELAY: 1000,
  /** Request timeout (ms) */
  REQUEST_TIMEOUT: 30000,
  /** Job timeout (ms) */
  JOB_TIMEOUT: 15 * 60 * 1000, // 15 minutes
  /** Total progress steps */
  PROGRESS_TOTAL_STEPS: 5, // start -> repos -> devs -> intros -> save -> complete
  /** Redis channel prefix for progress events */
  REDIS_CHANNEL_PREFIX: 'trending:progress:',
} as const;

// ============================================
// Error Types
// ============================================

/**
 * Error for when job is already running
 */
export class TrendingJobAlreadyRunningError extends Error {
  constructor() {
    super('A trending fetch job is already running');
    this.name = 'TrendingJobAlreadyRunningError';
  }
}

/**
 * Error for rate limiting
 */
export class TrendingRateLimitError extends Error {
  constructor(retryAfter?: number) {
    super(`GitHub rate limit exceeded${retryAfter ? `. Retry after ${retryAfter} seconds` : ''}`);
    this.name = 'TrendingRateLimitError';
  }
}

/**
 * Error for parsing failures
 */
export class TrendingParseError extends Error {
  constructor(message: string) {
    super(`Failed to parse trending page: ${message}`);
    this.name = 'TrendingParseError';
  }
}
