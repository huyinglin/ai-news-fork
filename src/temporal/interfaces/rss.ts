/**
 * RSS Feed TypeScript Interfaces
 *
 * Feature: Unified Subscription Management - RSS Support
 */

// ============================================
// RSS Feed Types
// ============================================

/**
 * Raw RSS item from parsed feed
 */
export interface RssFeedItemFromAPI {
  guid: string;
  title: string;
  link: string;
  content: string | null;
  pubDate: string | null;
  author: string | null;
  categories: string[];
}

/**
 * RSS feed metadata from fetch
 */
export interface RssFeedMetadata {
  title: string | null;
  description: string | null;
  link: string | null;
  language: string | null;
  lastBuildDate: string | null;
}

/**
 * Processed RSS item after LLM translation/summary
 */
export interface ProcessedRssItem {
  guid: string;
  title: string;
  titleCn: string | null;
  link: string;
  content: string | null;
  contentCn: string | null;
  summaryCn: string | null;
  pubDate: Date | null;
  author: string | null;
  categories: string[];
}

// ============================================
// Job Types
// ============================================

/**
 * Input for starting a RSS fetch job
 */
export interface RssFetchJobInput {
  sourceId: string;
  jobId: string;
  userId: string;
  sourceUrl: string;
  config?: Record<string, unknown>;
}

/**
 * Result of a completed fetch job
 */
export interface RssFetchJobResult {
  success: boolean;
  jobId: string;
  itemCount: number;
  errorMessage?: string;
}

/**
 * RSS feed configuration
 */
export interface RssFeedConfig {
  /** CSS selector for extracting full content (optional) */
  contentSelector?: string;
  /** Whether to translate content to Chinese */
  translateContent?: boolean;
  /** Whether to generate summary */
  generateSummary?: boolean;
  /** Maximum items per fetch */
  maxItems?: number;
}

// ============================================
// Progress Event Types
// ============================================

/**
 * Progress event types
 */
export type RssProgressEventType =
  | 'STARTED'
  | 'FETCHING_FEED'
  | 'PARSING_ITEMS'
  | 'EXTRACTING_CONTENT'
  | 'PROCESSING_LLM'
  | 'SAVING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

/**
 * Step status
 */
export type RssProgressStepStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';

/**
 * Progress step information
 */
export interface RssProgressStep {
  name: string;
  current: number;
  total: number;
  status: RssProgressStepStatus;
}

/**
 * Detailed progress information
 */
export interface RssProgressDetail {
  itemId?: string;
  title?: string;
  success?: boolean;
  error?: string;
  duration?: number;
}

/**
 * Complete progress event
 */
export interface RssProgressEvent {
  id: string;
  jobId: string;
  sourceId: string;
  type: RssProgressEventType;
  step: RssProgressStep;
  message: string;
  detail?: RssProgressDetail;
  timestamp: Date;
}

/**
 * Input for publishProgress activity
 */
export interface RssPublishProgressInput {
  jobId: string;
  sourceId: string;
  userId: string;
  type: RssProgressEventType;
  step: RssProgressStep;
  message: string;
  detail?: RssProgressDetail;
}

// ============================================
// Activity Result Types
// ============================================

/**
 * Result of startRssFetchJob activity
 */
export interface StartRssFetchJobResult {
  jobId: string;
  alreadyRunning: boolean;
}

/**
 * Result of fetchRssFeed activity
 */
export interface FetchRssFeedResult {
  items: RssFeedItemFromAPI[];
  metadata: RssFeedMetadata;
  etag: string | null;
  lastModified: string | null;
}

/**
 * Result of saveRssItems activity
 */
export interface SaveRssItemsResult {
  savedCount: number;
  updatedCount: number;
}

// ============================================
// Workflow Types
// ============================================

/**
 * Workflow parameters
 */
export interface RssFetchWorkflowParams {
  sourceId: string;
  jobId: string;
  userId: string;
  sourceUrl: string;
  config?: RssFeedConfig;
}

/**
 * Workflow result
 */
export interface RssFetchWorkflowResult {
  success: boolean;
  jobId: string;
  itemCount: number;
  reason?: string;
  errorMessage?: string;
}

// ============================================
// Constants
// ============================================

export const RSS_CONSTANTS = {
  /** Maximum items to fetch per request */
  MAX_ITEMS_PER_FETCH: 50,
  /** Request timeout (ms) */
  REQUEST_TIMEOUT: 30000,
  /** Maximum content length to extract (chars) */
  MAX_CONTENT_LENGTH: 50000,
  /** Total progress steps */
  PROGRESS_TOTAL_STEPS: 5,
  /** User agent for RSS fetching */
  USER_AGENT: 'GitHub-Sentinel/1.0 (RSS Feed Reader)',
} as const;

// ============================================
// Step Names
// ============================================

export const RSS_STEP_NAMES = {
  STARTED: '任务启动',
  FETCHING_FEED: '获取 RSS 源',
  PARSING_ITEMS: '解析文章列表',
  EXTRACTING_CONTENT: '提取文章内容',
  PROCESSING_LLM: 'AI 翻译/摘要',
  SAVING: '保存数据',
  COMPLETED: '任务完成',
  FAILED: '任务失败',
  CANCELLED: '任务取消',
} as const;
