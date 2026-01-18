/**
 * Shared Activity Proxies for Temporal Workflows
 * Extracted from workflows.ts to promote code reuse
 *
 * This file contains all proxyActivities configurations used across workflows.
 * Each proxy is configured with appropriate timeouts and retry policies.
 */

import { proxyActivities } from '@temporalio/workflow';

// ============================================
// Type Imports from interfaces
// ============================================

import type {
  RecordDashboardActivityInput,
  RecordDashboardActivityResult,
} from '../../workers/node/activities/dashboard';
import type {
  ActivityItemData,
  AIReportResult,
  CoverageCheckResult,
  FetchOutput,
  SubscriptionInfo,
} from '../interfaces';
import type {
  ArxivJobStatusInfo,
  ArxivPaperFromAPI,
  ArxivPublishProgressInput,
  PaperForRanking,
  ProcessedArxivPaper,
  SavePapersResult,
  StartArxivFetchJobResult,
} from '../interfaces/arxiv';
import type {
  HNJobStatusInfo,
  HNStoryFromAPI,
  ProcessedHNStory,
  PublishProgressInput,
  SaveStoriesResult,
  StartFetchJobResult,
  StoryForRanking,
} from '../interfaces/hackerNews';
import type {
  EnrichedTrendingDeveloper,
  EnrichedTrendingRepo,
  PublishTrendingProgressInput,
  StartTrendingFetchJobResult,
  TrendingDateRange,
  TrendingDeveloperData,
  TrendingRepoData,
} from '../interfaces/trending';
import type {
  AudioDownloadResult,
  CaptionCheckResult,
  FetchedTranscript,
  PublishYouTubeProgressInput,
  StartJobResult,
  WhisperTranscriptionResult,
  YouTubeVideoStep,
} from '../interfaces/youtube';

// ============================================
// Activity Interfaces
// ============================================

export interface NodeActivities {
  fetchGitHubUpdates: (input: {
    subscriptionId: string;
    owner: string;
    repo: string;
    since?: string;
  }) => Promise<FetchOutput>;
  validateRepository: (owner: string, repo: string) => Promise<boolean>;
  getDailySubscriptions: () => Promise<SubscriptionInfo[]>;
  getWeeklySubscriptions: () => Promise<SubscriptionInfo[]>;
  saveRepositoryUpdate: (data: FetchOutput) => Promise<string>;
  updateSubscriptionStatus: (id: string, status: string) => Promise<void>;
  saveReport: (input: {
    userId: string;
    repositoryUpdateId: string;
    title: string;
    content: string;
    summary: string;
  }) => Promise<{ reportId: string }>;
  sendNotifications: (input: {
    userId: string;
    reportId: string;
    repoName: string;
    notifyPref: string;
    email: string | null;
  }) => Promise<void>;
  // AI Report generation using DashScope (Node.js)
  analyzeWithAI: (input: {
    owner: string;
    repo: string;
    commits: unknown[];
    issues: unknown[];
    pullRequests: unknown[];
    period: string;
  }) => Promise<{
    title: string;
    content: string;
    summary: string;
  }>;
  // T080-T081: Report cleanup activities
  softDeleteExpiredReports: () => Promise<number>;
  hardDeleteOldReports: () => Promise<number>;

  // Activity Tracking Feature
  fetchGitHubActivityByDate: (input: {
    owner: string;
    repo: string;
    date: string;
  }) => Promise<ActivityItemData[]>;
  checkCoverage: (input: { subscriptionId: string; date: string }) => Promise<CoverageCheckResult>;
  saveActivityItems: (input: {
    subscriptionId: string;
    date: string;
    items: ActivityItemData[];
  }) => Promise<{ savedCount: number; skippedCount: number }>;
  sanitizeActivityItems: (items: ActivityItemData[]) => Promise<ActivityItemData[]>;

  // AI Report Generation (T20/T21)
  getActivitiesForReport: (input: {
    subscriptionId: string;
    startDate: string;
    endDate: string;
  }) => Promise<ActivityItemData[]>;
  generateAIReport: (input: {
    owner: string;
    repo: string;
    activities: ActivityItemData[];
    periodStart: string;
    periodEnd: string;
  }) => Promise<AIReportResult>;
  saveActivityReport: (input: {
    userId: string;
    subscriptionId: string;
    title: string;
    content: string;
    summary: string;
    periodStart: string;
    periodEnd: string;
  }) => Promise<{ reportId: string }>;

  // Data Cleanup (T24)
  cleanupActivityBatch: (input: {
    retentionDays: number;
    batchSize: number;
  }) => Promise<{ deleted: number; hasMore: boolean }>;
  hardDeleteActivityBatch: (input: {
    retentionDays: number;
    batchSize: number;
  }) => Promise<{ deleted: number; hasMore: boolean }>;
  cleanupCoverageBatch: (input: {
    retentionDays: number;
    batchSize: number;
  }) => Promise<{ deleted: number; hasMore: boolean }>;
}

export interface PythonActivities {
  analyzeRepoData: (input: {
    owner: string;
    repo: string;
    commits: unknown[];
    issues: unknown[];
    pullRequests: unknown[];
    period: string;
  }) => Promise<{
    title: string;
    content: string;
    summary: string;
    provider: string;
    model: string;
  }>;
}

// HN Activities Interface
export interface HNActivities {
  fetchTopStoryIds: () => Promise<number[]>;
  fetchStoryDetails: (storyIds: number[]) => Promise<HNStoryFromAPI[]>;
  fetchArticleContents: (
    urls: Array<{ url: string; storyId: number }>
  ) => Promise<Record<number, string | null>>;
  generateSummaries: (
    stories: Array<{ storyId: number; title: string; content: string | null }>
  ) => Promise<
    Record<number, { title: string; summary: string; translatedContent: string | null }>
  >;
  rankStoriesByRelevance: (stories: StoryForRanking[]) => Promise<number[]>;
  startFetchJob: (triggeredBy?: string) => Promise<StartFetchJobResult>;
  saveStories: (jobId: string, stories: ProcessedHNStory[]) => Promise<SaveStoriesResult>;
  updateJobStatus: (
    jobId: string,
    status: 'COMPLETED' | 'FAILED',
    itemCount: number,
    errorMessage?: string
  ) => Promise<HNJobStatusInfo>;
  cleanupStaleJobs: () => Promise<number>;
  // Progress publishing activity (006-realtime-progress-stream)
  publishProgress: (input: PublishProgressInput) => Promise<void>;
}

// arXiv Activities Interface
export interface ArxivActivities {
  fetchArxivPaperList: (categories: string[]) => Promise<ArxivPaperFromAPI[]>;
  generatePaperSummaries: (
    papers: ArxivPaperFromAPI[]
  ) => Promise<Record<string, { titleCn: string; abstractCn: string; conclusions: string }>>;
  rankPapersByRelevance: (papers: PaperForRanking[]) => Promise<string[]>;
  startArxivFetchJob: (triggeredBy?: string) => Promise<StartArxivFetchJobResult>;
  saveArxivPapers: (jobId: string, papers: ProcessedArxivPaper[]) => Promise<SavePapersResult>;
  updateArxivJobStatus: (
    jobId: string,
    status: 'COMPLETED' | 'FAILED',
    itemCount: number,
    errorMessage?: string
  ) => Promise<ArxivJobStatusInfo>;
  publishArxivProgress: (input: ArxivPublishProgressInput) => Promise<void>;
}

// Trending Activities Interface
export interface TrendingActivities {
  startTrendingFetchJob: (
    dateRange: TrendingDateRange,
    triggeredBy?: string
  ) => Promise<StartTrendingFetchJobResult>;
  fetchTrendingRepos: (
    dateRange: TrendingDateRange,
    programmingLanguage?: string,
    spokenLanguage?: string
  ) => Promise<TrendingRepoData[]>;
  fetchTrendingDevelopers: (
    dateRange: TrendingDateRange,
    programmingLanguage?: string,
    spokenLanguage?: string
  ) => Promise<TrendingDeveloperData[]>;
  generateRepoIntrosBatch: (
    repos: TrendingRepoData[]
  ) => Promise<Array<TrendingRepoData & { descriptionCn: string | null }>>;
  generateDeveloperIntrosBatch: (
    developers: TrendingDeveloperData[]
  ) => Promise<EnrichedTrendingDeveloper[]>;
  enrichReposWithLanguages: (
    repos: Array<TrendingRepoData & { descriptionCn: string | null }>
  ) => Promise<EnrichedTrendingRepo[]>;
  saveTrendingData: (
    jobId: string,
    dateRange: TrendingDateRange,
    repos: EnrichedTrendingRepo[],
    developers: EnrichedTrendingDeveloper[]
  ) => Promise<{ repoCount: number; devCount: number }>;
  updateTrendingJobStatus: (
    jobId: string,
    status: 'COMPLETED' | 'FAILED',
    repoCount: number,
    devCount: number,
    errorMessage?: string
  ) => Promise<unknown>;
  publishTrendingProgress: (input: PublishTrendingProgressInput) => Promise<void>;
  cleanupStaleTrendingJobs: () => Promise<number>;
}

// YouTube Activities Interface
export interface YouTubeActivities {
  // Job Management
  startProcessingJob: (videoId: string, userId: string) => Promise<StartJobResult>;
  prepareVideoForProcessing: (
    videoId: string,
    triggeredBy: string
  ) => Promise<{
    videoId: string;
    youtubeVideoId: string;
    title: string;
    description: string | null;
    duration: number | null;
    jobId: string;
    alreadyRunning: boolean;
    alreadyProcessed: boolean;
  }>;
  updateJobProgress: (
    jobId: string,
    step: YouTubeVideoStep,
    progress: number,
    message?: string
  ) => Promise<void>;
  completeJob: (jobId: string, videoId: string, success: boolean, error?: string) => Promise<void>;

  // Caption/Transcript
  checkCaptionAvailability: (youtubeVideoId: string) => Promise<CaptionCheckResult>;
  fetchYouTubeCaptions: (youtubeVideoId: string, language?: string) => Promise<FetchedTranscript>;

  // Audio Processing
  downloadAudio: (youtubeVideoId: string, maxDuration?: number) => Promise<AudioDownloadResult>;
  transcribeWithWhisper: (audioPath: string) => Promise<WhisperTranscriptionResult>;

  // Cleanup
  cleanupTempFiles: (jobId: string) => Promise<void>;
  setTempDir: (jobId: string, tempDir: string) => Promise<void>;

  // Results
  saveTranscriptResults: (
    videoId: string,
    transcript: string,
    transcriptCn: string | null,
    usedCaptions: boolean
  ) => Promise<void>;
  saveAnalysisResults: (
    videoId: string,
    results: {
      titleCn?: string;
      summaryCn?: string;
      descriptionCn?: string;
      keyPoints?: string[];
      videoAnalysis?: object;
      processingCost?: number;
      apiCallCount?: number;
    }
  ) => Promise<void>;

  // Settings & Quota
  getYouTubeSettings: () => Promise<{
    maxVideoDuration: number;
    maxVideosPerChannelPerDay: number;
    maxConcurrentJobs: number;
    preferCaptions: boolean;
    skipProcessingIfNoCaptions: boolean;
  }>;
  checkProcessingQuota: (channelId: string) => Promise<{
    canProcess: boolean;
    reason?: string;
    currentCount: number;
    maxCount: number;
  }>;

  // Progress
  publishYouTubeProgress: (input: PublishYouTubeProgressInput) => Promise<void>;

  // Transcript Segments & Hotspots
  saveTranscriptSegments: (
    videoId: string,
    segments: Array<{ text: string; start: number; duration: number }>
  ) => Promise<void>;
  saveVideoHotspots: (
    videoId: string,
    hotspots: Array<{
      id: string;
      startTime: number;
      title: string;
      description: string;
      type: string;
      importance: number;
    }>
  ) => Promise<void>;

  // Daily Sync Activities
  getActiveChannels: () => Promise<
    Array<{
      id: string;
      channelId: string;
      channelName: string;
      channelUrl: string;
      lastSyncAt: Date | null;
    }>
  >;
  getChannelBySourceId: (channelId: string) => Promise<{
    id: string;
    channelId: string;
    channelName: string;
    channelUrl: string;
    lastSyncAt: Date | null;
  } | null>;
  fetchChannelVideosInitial: (
    channelId: string,
    maxResults?: number
  ) => Promise<
    Array<{
      youtubeVideoId: string;
      channelId: string;
      title: string;
      description: string | null;
      thumbnailUrl: string | null;
      duration: number | null;
      publishedAt: string;
      viewCount: number | null;
      likeCount: number | null;
    }>
  >;
  fetchChannelVideosWithFilter: (
    channelId: string,
    publishedAfter: string // ISO date string
  ) => Promise<
    Array<{
      youtubeVideoId: string;
      channelId: string;
      title: string;
      description: string | null;
      thumbnailUrl: string | null;
      duration: number | null;
      publishedAt: string; // ISO date string
      viewCount: number | null;
      likeCount: number | null;
    }>
  >;
  saveChannelVideos: (
    videos: Array<{
      youtubeVideoId: string;
      channelId: string;
      title: string;
      description: string | null;
      thumbnailUrl: string | null;
      duration: number | null;
      publishedAt: string;
      viewCount: number | null;
      likeCount: number | null;
    }>
  ) => Promise<{
    savedCount: number;
    updatedCount: number;
    /** IDs of newly saved videos (not updates) */
    savedVideoIds: string[];
  }>;
  updateChannelSyncTime: (channelId: string) => Promise<void>;
  getSyncSettings: () => Promise<{
    syncHour: number;
    syncTimezone: string;
    autoProcessNewVideos: boolean;
    maxVideosPerSync: number;
    maxVideoDuration: number;
  }>;
  /** Schedule videos for AI processing - creates jobs and starts workflows */
  scheduleVideosForProcessing: (
    videoIds: string[],
    maxConcurrent: number
  ) => Promise<{
    scheduledCount: number;
    skippedCount: number;
    errors: string[];
  }>;

  // ============================================
  // Queue Management Activities (Batch Processing)
  // ============================================

  /** Add videos to processing queue */
  addToProcessingQueue: (
    videoIds: string[],
    addedBy?: string,
    batchId?: string
  ) => Promise<{
    addedCount: number;
    skippedCount: number;
    queueItems: Array<{ videoId: string; priority: number }>;
  }>;

  /** Fetch next videos from queue for processing */
  fetchNextFromQueue: (limit?: number) => Promise<
    Array<{
      id: string;
      videoId: string;
      priority: number;
      priorityReason: string | null;
      attemptCount: number;
    }>
  >;

  /** Update queue item status */
  updateQueueItemStatus: (
    videoId: string,
    status: 'COMPLETED' | 'FAILED' | 'SKIPPED' | 'CANCELLED',
    error?: string
  ) => Promise<void>;

  /** Create a new processing batch */
  createProcessingBatch: (
    triggeredBy: string,
    maxConcurrent?: number
  ) => Promise<{
    batchId: string;
    totalVideos: number;
  }>;

  /** Update batch progress */
  updateBatchProgress: (
    batchId: string,
    updates: {
      completedVideos?: number;
      failedVideos?: number;
      skippedVideos?: number;
      totalCost?: number;
      totalTokens?: number;
    }
  ) => Promise<void>;

  /** Complete a processing batch */
  completeBatch: (
    batchId: string,
    stoppedReason: 'completed' | 'timeout' | 'cancelled' | 'budget_exceeded'
  ) => Promise<{
    processedCount: number;
    failedCount: number;
    skippedCount: number;
    totalCost: number;
    duration: number;
  }>;

  /** Check if budget allows processing */
  checkBudget: () => Promise<{
    canProceed: boolean;
    currentDailyCost: number;
    dailyBudget: number | null;
    reason?: string;
  }>;

  /** Record processing cost */
  recordProcessingCost: (cost: number) => Promise<void>;

  /** Get queue processing settings */
  getQueueSettings: () => Promise<{
    queueMaxConcurrent: number;
    queueMaxVideosPerHour: number;
    queueMaxVideosPerDay: number;
    dashscopeTPM: number;
    dashscopeRPM: number;
    dailyBudget: number | null;
    onBudgetExceeded: string;
  }>;

  /** Get queue statistics */
  getQueueStats: () => Promise<{
    totalQueued: number;
    totalProcessing: number;
    totalCompleted: number;
    totalFailed: number;
    totalSkipped: number;
  }>;

  /** Set batch workflow ID */
  setBatchWorkflowId: (batchId: string, workflowId: string) => Promise<void>;

  /** Pause/Resume batch */
  setBatchPaused: (batchId: string, isPaused: boolean) => Promise<void>;
}

// Dashboard Activities Interface
export interface DashboardActivities {
  recordDashboardActivity: (
    input: RecordDashboardActivityInput
  ) => Promise<RecordDashboardActivityResult>;
}

// YouTube Python Activities Interface
export interface YouTubePythonActivities {
  translate_to_chinese: (
    text: string,
    source_language?: string,
    preserve_formatting?: boolean
  ) => Promise<{ translated_text: string; provider: string; model: string }>;
  generate_video_summary: (
    transcript: string,
    title?: string,
    channel_name?: string,
    duration_seconds?: number,
    description?: string
  ) => Promise<{
    title_cn: string;
    summary_cn: string;
    description_cn: string;
    key_points: string[];
    provider: string;
    model: string;
  }>;
  extract_video_hotspots: (
    transcript_segments: Array<{
      text: string;
      textCn?: string;
      start: number;
      duration: number;
      index: number;
    }>,
    title?: string,
    summary_cn?: string,
    duration_seconds?: number,
    max_hotspots?: number
  ) => Promise<{
    hotspots: Array<{
      id: string;
      startTime: number;
      title: string;
      description: string;
      type: string;
      importance: number;
    }>;
    provider: string;
    model: string;
  }>;
}

// ============================================
// Activity Proxies
// ============================================

/**
 * Node activities proxy with standard retry configuration
 * Used for general GitHub operations and report generation
 */
export const nodeActivities = proxyActivities<NodeActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '5m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '1s',
    backoffCoefficient: 2,
  },
});

/**
 * Python activities proxy for AI/ML operations
 * Longer timeout for LLM processing
 */
export const pythonActivities = proxyActivities<PythonActivities>({
  taskQueue: 'python-queue',
  startToCloseTimeout: '10m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '2s',
    backoffCoefficient: 2,
  },
});

/**
 * Activity tracking proxy with specific retry configuration
 * Longer timeout for fetching large repos, with non-retryable error types
 */
export const activityTrackingActivities = proxyActivities<NodeActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '10m',
  heartbeatTimeout: '1m',
  retry: {
    maximumAttempts: 5,
    initialInterval: '2s',
    backoffCoefficient: 2,
    nonRetryableErrorTypes: ['RATE_LIMITED', 'PERMISSION_DENIED', 'NOT_FOUND'],
  },
});

/**
 * Report generation activities proxy
 * 5 minute timeout for AI generation
 */
export const reportGenerationActivities = proxyActivities<NodeActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '5m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '2s',
    backoffCoefficient: 2,
  },
});

/**
 * Cleanup activities proxy with conservative settings
 * 2 minute timeout for batch cleanup operations
 */
export const cleanupActivities = proxyActivities<NodeActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '2m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '1s',
    backoffCoefficient: 2,
  },
});

/**
 * Hacker News activities proxy
 * 10 minute timeout with non-retryable error types for security
 * 2 minute heartbeat to detect unresponsive workers
 */
export const hnActivities = proxyActivities<HNActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '10m',
  heartbeatTimeout: '2m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '1s',
    backoffCoefficient: 2,
    nonRetryableErrorTypes: ['SSRFBlockedError', 'QuotaExceededError'],
  },
});

/**
 * arXiv activities proxy
 * 15 minute timeout for LLM processing
 * 2 minute heartbeat to detect unresponsive workers
 */
export const arxivActivities = proxyActivities<ArxivActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '15m',
  heartbeatTimeout: '2m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '2s',
    backoffCoefficient: 2,
    nonRetryableErrorTypes: ['ArxivAPIError', 'ArxivQuotaExceededError'],
  },
});

/**
 * GitHub Trending activities proxy
 * 15 minute timeout for LLM processing
 * 2 minute heartbeat to detect unresponsive workers
 */
export const trendingActivities = proxyActivities<TrendingActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '15m',
  heartbeatTimeout: '2m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '2s',
    backoffCoefficient: 2,
    nonRetryableErrorTypes: ['TrendingJobAlreadyRunningError', 'TrendingRateLimitError'],
  },
});

/**
 * YouTube Node activities proxy
 * 10 minute timeout for video processing
 * 2 minute heartbeat to detect unresponsive workers
 */
export const youtubeActivities = proxyActivities<YouTubeActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '10m',
  heartbeatTimeout: '2m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '2s',
    backoffCoefficient: 2,
    nonRetryableErrorTypes: ['VideoTooLongError', 'YouTubeQuotaExceededError', 'NoTranscriptError'],
  },
});

/**
 * YouTube Python activities proxy for AI processing
 * 15 minute timeout for LLM processing
 */
export const youtubePythonActivities = proxyActivities<YouTubePythonActivities>({
  taskQueue: 'python-queue',
  startToCloseTimeout: '15m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '3s',
    backoffCoefficient: 2,
  },
});

/**
 * Dashboard activities proxy for recording workflow completions
 * Short timeout as it's just a database write
 */
export const dashboardActivities = proxyActivities<DashboardActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '30s',
  retry: {
    maximumAttempts: 3,
    initialInterval: '1s',
    backoffCoefficient: 2,
  },
});

/**
 * YouTube Queue activities proxy for batch processing
 * Short timeout as these are just database operations
 */
export const youtubeQueueActivities = proxyActivities<YouTubeActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '1m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '1s',
    backoffCoefficient: 2,
  },
});

// ============================================
// YouTube Log Activities
// ============================================

export interface YouTubeLogActivities {
  createSyncLog: (input: {
    syncType: 'scheduled' | 'manual';
    totalChannels: number;
  }) => Promise<string>;

  recordChannelSync: (input: {
    syncLogId: string;
    channelId: string;
    channelName: string;
    status: 'success' | 'failed' | 'skipped';
    videosFound: number;
    durationMs: number;
    errorMessage?: string;
  }) => Promise<void>;

  completeSyncLog: (input: {
    syncLogId: string;
    status: 'completed' | 'failed';
    processingBatchId?: string;
  }) => Promise<void>;

  recordLLMCall: (input: {
    videoId: string;
    jobId: string;
    batchId?: string;
    step: 'translating' | 'summarizing' | 'extracting_hotspots';
    model: string;
    provider: string;
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
    success: boolean;
    errorMessage?: string;
  }) => Promise<void>;

  updateBatchConcurrency: (batchId: string, concurrency: number) => Promise<void>;

  recordRateLimitHit: (batchId: string) => Promise<void>;
}

/**
 * YouTube Log activities proxy for sync and LLM logging
 * Short timeout as these are just database operations
 */
export const youtubeLogActivities = proxyActivities<YouTubeLogActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '30s',
  retry: {
    maximumAttempts: 3,
    initialInterval: '1s',
    backoffCoefficient: 2,
  },
});

// ============================================
// Notification Activities
// ============================================

export interface NotificationActivities {
  createNotification: (input: {
    type: 'success' | 'warning' | 'error' | 'info';
    title: string;
    message: string;
    source: 'youtube_sync' | 'youtube_process' | 'system';
    sourceId?: string;
    actionUrl?: string;
    expiresInMinutes?: number;
  }) => Promise<string>;

  notifySyncComplete: (params: {
    syncLogId: string;
    successChannels: number;
    failedChannels: number;
    totalChannels: number;
    newVideosFound: number;
  }) => Promise<void>;

  notifyProcessingComplete: (params: {
    batchId: string;
    processedCount: number;
    failedCount: number;
    totalCost: number;
  }) => Promise<void>;

  notifyBudgetExceeded: (dailyBudget: number) => Promise<void>;

  notifyRateLimitHit: () => Promise<void>;
}

export const notificationActivities = proxyActivities<NotificationActivities>({
  startToCloseTimeout: '10s',
  retry: {
    maximumAttempts: 2,
  },
});
