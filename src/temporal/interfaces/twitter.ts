/**
 * Twitter TypeScript Interfaces
 *
 * Feature: Twitter Hot Tweets Integration
 */

// ============================================
// Twitter API Response Types (twitterapi.io)
// ============================================

/**
 * Raw user data from Twitter API
 */
export interface TwitterUserFromAPI {
  id: string; // Twitter user ID
  userName: string; // @handle
  name: string; // Display name
  profilePicture: string | null;
  description: string | null;
  followers: number;
  following: number;
}

/**
 * Raw tweet data from Twitter API
 */
export interface TweetFromAPI {
  id: string; // Tweet ID
  text: string;
  createdAt: string; // ISO timestamp
  author: {
    id: string;
    userName: string;
    name: string;
    profilePicture: string | null;
  };
  likeCount: number;
  retweetCount: number;
  replyCount: number;
  viewCount: number;
  media?: {
    type: string;
    url: string;
  }[];
}

// ============================================
// Processed Types
// ============================================

/**
 * Processed user data for database
 */
export interface ProcessedTwitterUser {
  twitterId: string;
  username: string;
  displayName: string;
  profileImageUrl: string | null;
  description: string | null;
  followersCount: number;
  followingCount: number;
}

/**
 * Processed tweet data for database
 */
export interface ProcessedTweet {
  tweetId: string;
  authorTwitterId: string;
  text: string;
  textCn: string | null;
  mediaUrls: string[];
  likeCount: number;
  retweetCount: number;
  replyCount: number;
  viewCount: number;
  tweetedAt: Date;
}

// ============================================
// Job Types
// ============================================

/**
 * Input for starting a Twitter fetch job
 */
export interface TwitterFetchJobInput {
  jobId: string;
  triggeredBy: string;
}

/**
 * Result of a completed fetch job
 */
export interface TwitterFetchJobResult {
  success: boolean;
  jobId: string;
  followingsCount: number;
  tweetsCount: number;
  translatedCount: number;
  errorMessage?: string;
}

/**
 * Twitter settings from database
 */
export interface TwitterSettingsData {
  id: string;
  targetUsername: string | null;
  maxFollowings: number;
  tweetsPerUser: number;
  syncEnabled: boolean;
  syncHour: number;
  syncMinute: number;
  enableTranslation: boolean;
}

// ============================================
// Progress Event Types
// ============================================

/**
 * Progress event types
 */
export type TwitterProgressEventType =
  | 'STARTED'
  | 'FETCHING_FOLLOWINGS'
  | 'FETCHING_TWEETS'
  | 'TRANSLATING'
  | 'CALCULATING_RANKS'
  | 'SAVING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

/**
 * Step status (supports both uppercase and lowercase for API/DB compatibility)
 */
export type TwitterProgressStepStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'FAILED'
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'failed';

/**
 * Progress step information
 */
export interface TwitterProgressStep {
  name: string;
  current: number;
  total: number;
  status: TwitterProgressStepStatus;
}

/**
 * Detailed progress information
 */
export interface TwitterProgressDetail {
  username?: string;
  tweetId?: string;
  success?: boolean;
  error?: string;
  duration?: number;
}

/**
 * Complete progress event
 */
export interface TwitterProgressEvent {
  id: string;
  jobId: string;
  type: TwitterProgressEventType;
  step: TwitterProgressStep;
  message: string;
  detail?: TwitterProgressDetail;
  timestamp: Date;
}

/**
 * Input for publishProgress activity
 */
export interface TwitterPublishProgressInput {
  jobId: string;
  userId: string;
  type: TwitterProgressEventType;
  step: TwitterProgressStep;
  message: string;
  detail?: TwitterProgressDetail;
}

// ============================================
// Activity Input/Result Types
// ============================================

/**
 * Input for fetchFollowings activity
 */
export interface FetchFollowingsInput {
  username: string;
  limit: number;
}

/**
 * Result of fetchFollowings activity
 */
export interface FetchFollowingsResult {
  users: ProcessedTwitterUser[];
  totalFetched: number;
}

/**
 * Input for fetchUserTweets activity
 */
export interface FetchUserTweetsInput {
  userId: string;
  username: string;
  limit: number;
}

/**
 * Result of fetchUserTweets activity
 */
export interface FetchUserTweetsResult {
  tweets: TweetFromAPI[];
  userId: string;
}

/**
 * Input for saveTweets activity
 */
export interface SaveTweetsInput {
  users: ProcessedTwitterUser[];
  tweets: TweetFromAPI[];
}

/**
 * Result of saveTweets activity
 */
export interface SaveTweetsResult {
  newTweets: number;
  newTweetIds: string[];
  updatedTweets: number;
  newUsers: number;
}

/**
 * Input for translateTweets activity
 */
export interface TranslateTweetsInput {
  tweetIds: string[];
  batchSize?: number;
}

/**
 * Result of translateTweets activity
 */
export interface TranslateTweetsResult {
  translatedCount: number;
  failedCount: number;
}

// ============================================
// Workflow Types
// ============================================

/**
 * Workflow parameters
 */
export interface TwitterFetchWorkflowParams {
  jobId: string;
  triggeredBy: string;
}

/**
 * Workflow result
 */
export interface TwitterFetchWorkflowResult {
  success: boolean;
  jobId: string;
  followingsCount: number;
  tweetsCount: number;
  translatedCount: number;
  errorMessage?: string;
}

// ============================================
// Constants
// ============================================

export const TWITTER_CONSTANTS = {
  /** Maximum followings to fetch */
  MAX_FOLLOWINGS: 100,
  /** Maximum tweets per user */
  MAX_TWEETS_PER_USER: 20,
  /** Request timeout (ms) */
  REQUEST_TIMEOUT: 30000,
  /** Delay between API calls (ms) */
  API_DELAY: 100,
  /** Batch size for translation */
  TRANSLATION_BATCH_SIZE: 10,
  /** Total progress steps */
  PROGRESS_TOTAL_STEPS: 6,
  /** API base URL */
  API_BASE_URL: 'https://api.twitterapi.io',
} as const;

// ============================================
// Step Names
// ============================================

export const TWITTER_STEP_NAMES = {
  STARTED: '任务启动',
  FETCHING_FOLLOWINGS: '获取关注列表',
  FETCHING_TWEETS: '获取推文',
  TRANSLATING: 'AI 翻译',
  CALCULATING_RANKS: '计算热度排名',
  SAVING: '保存数据',
  COMPLETED: '任务完成',
  FAILED: '任务失败',
  CANCELLED: '任务取消',
} as const;
