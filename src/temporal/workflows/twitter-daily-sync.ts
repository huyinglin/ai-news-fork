/**
 * Twitter Daily Sync Workflow
 * Fetches tweets from configured Twitter account's following list
 *
 * Schedule: Daily at 22:00 UTC (06:00 Asia/Shanghai next day)
 */

import { proxyActivities, sleep } from '@temporalio/workflow';
import type { TwitterSettingsData } from '../interfaces/twitter';

// ============================================
// Types
// ============================================

export interface TwitterDailySyncInput {
  triggeredBy?: string;
}

export interface TwitterDailySyncOutput {
  success: boolean;
  jobId?: string;
  followingsCount: number;
  tweetsCount: number;
  translatedCount: number;
  error?: string;
}

// ============================================
// Activity Interface
// ============================================

interface TwitterDailySyncActivities {
  getTwitterSettings: () => Promise<TwitterSettingsData>;
  startTwitterFetchJob: (
    triggeredBy: string
  ) => Promise<{ jobId: string; alreadyRunning: boolean }>;
  fetchFollowings: (input: { username: string; limit: number }) => Promise<{
    users: Array<{
      twitterId: string;
      username: string;
      displayName: string;
      profileImageUrl: string | null;
      description: string | null;
      followersCount: number;
      followingCount: number;
    }>;
  }>;
  fetchUserTweets: (input: { userId: string; username: string; limit: number }) => Promise<{
    tweets: Array<{
      tweetId: string;
      authorId: string;
      text: string;
      createdAt: string;
      likeCount: number;
      retweetCount: number;
      replyCount: number;
      quoteCount: number;
      viewCount: number | null;
      lang: string | null;
      isRetweet: boolean;
      isReply: boolean;
      mediaUrls: string[];
    }>;
  }>;
  saveTweets: (input: {
    users: Array<{
      twitterId: string;
      username: string;
      displayName: string;
      profileImageUrl: string | null;
      description: string | null;
      followersCount: number;
      followingCount: number;
    }>;
    tweets: Array<{
      tweetId: string;
      authorId: string;
      text: string;
      createdAt: string;
      likeCount: number;
      retweetCount: number;
      replyCount: number;
      quoteCount: number;
      viewCount: number | null;
      lang: string | null;
      isRetweet: boolean;
      isReply: boolean;
      mediaUrls: string[];
    }>;
  }) => Promise<{
    newTweets: number;
    updatedTweets: number;
    newTweetIds: string[];
  }>;
  translateTweets: (input: { tweetIds: string[]; batchSize?: number }) => Promise<{
    translatedCount: number;
    failedCount: number;
  }>;
  calculateHotRanks: () => Promise<{ updated: number }>;
  updateTwitterJobStatus: (
    jobId: string,
    status: 'COMPLETED' | 'FAILED',
    stats: {
      followingsCount: number;
      tweetsCount: number;
      translatedCount: number;
    },
    errorMessage?: string
  ) => Promise<void>;
  recordTwitterDashboardActivity: (input: {
    status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
    followingsCount: number;
    tweetsCount: number;
    jobId: string;
    triggeredBy: string;
    errorMessage?: string;
  }) => Promise<void>;
}

// ============================================
// Activity Proxy
// ============================================

const twitterActivities = proxyActivities<TwitterDailySyncActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '15m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '2s',
    backoffCoefficient: 2,
    nonRetryableErrorTypes: ['TwitterAPIError', 'TwitterQuotaExceededError'],
  },
});

// ============================================
// Constants
// ============================================

const API_DELAY = 1000; // 1 second delay between API calls

// ============================================
// Workflow
// ============================================

/**
 * Twitter Daily Sync Workflow
 *
 * Flow:
 * 1. Check if sync is enabled in settings
 * 2. Start fetch job
 * 3. Fetch followings
 * 4. Fetch tweets for each user
 * 5. Save tweets
 * 6. Translate new tweets (if enabled)
 * 7. Calculate hot ranks
 * 8. Record dashboard activity
 *
 * @param input - Workflow input
 * @returns Sync result with counts
 */
export async function twitterDailySyncWorkflow(
  input: TwitterDailySyncInput = {}
): Promise<TwitterDailySyncOutput> {
  const { triggeredBy = 'schedule' } = input;

  let jobId = '';
  let followingsCount = 0;
  let tweetsCount = 0;
  let translatedCount = 0;

  try {
    // Step 1: Get settings and check if sync is enabled
    const settings = await twitterActivities.getTwitterSettings();

    if (!settings.syncEnabled) {
      return {
        success: true,
        followingsCount: 0,
        tweetsCount: 0,
        translatedCount: 0,
        error: 'Twitter sync is disabled in settings',
      };
    }

    if (!settings.targetUsername) {
      return {
        success: false,
        followingsCount: 0,
        tweetsCount: 0,
        translatedCount: 0,
        error: 'Twitter target username not configured',
      };
    }

    // Step 2: Start fetch job
    const jobResult = await twitterActivities.startTwitterFetchJob(triggeredBy);
    jobId = jobResult.jobId;

    if (jobResult.alreadyRunning) {
      return {
        success: true,
        jobId,
        followingsCount: 0,
        tweetsCount: 0,
        translatedCount: 0,
        error: 'A Twitter fetch job is already running',
      };
    }

    // Step 3: Fetch followings
    const followingsResult = await twitterActivities.fetchFollowings({
      username: settings.targetUsername,
      limit: settings.maxFollowings,
    });

    followingsCount = followingsResult.users.length;

    if (followingsCount === 0) {
      await twitterActivities.updateTwitterJobStatus(jobId, 'COMPLETED', {
        followingsCount: 0,
        tweetsCount: 0,
        translatedCount: 0,
      });

      await twitterActivities.recordTwitterDashboardActivity({
        status: 'SUCCESS',
        followingsCount: 0,
        tweetsCount: 0,
        jobId,
        triggeredBy,
      });

      return {
        success: true,
        jobId,
        followingsCount: 0,
        tweetsCount: 0,
        translatedCount: 0,
      };
    }

    // Step 4: Fetch tweets for each user
    const allTweets: Array<{
      tweetId: string;
      authorId: string;
      text: string;
      createdAt: string;
      likeCount: number;
      retweetCount: number;
      replyCount: number;
      quoteCount: number;
      viewCount: number | null;
      lang: string | null;
      isRetweet: boolean;
      isReply: boolean;
      mediaUrls: string[];
    }> = [];

    for (let i = 0; i < followingsResult.users.length; i++) {
      const user = followingsResult.users[i];
      if (!user) continue;

      try {
        const tweetsResult = await twitterActivities.fetchUserTweets({
          userId: user.twitterId,
          username: user.username,
          limit: settings.tweetsPerUser,
        });
        allTweets.push(...tweetsResult.tweets);
      } catch (error) {
        // Log error but continue with other users
        console.warn(`Failed to fetch tweets for @${user.username}:`, error);
      }

      // Add delay between users to avoid rate limiting
      if (i < followingsResult.users.length - 1) {
        await sleep(API_DELAY);
      }
    }

    // Step 5: Save tweets
    const saveResult = await twitterActivities.saveTweets({
      users: followingsResult.users,
      tweets: allTweets,
    });

    tweetsCount = saveResult.newTweets;

    // Step 6: Translate new tweets (if enabled)
    if (settings.enableTranslation && saveResult.newTweetIds.length > 0) {
      const translateResult = await twitterActivities.translateTweets({
        tweetIds: saveResult.newTweetIds,
      });
      translatedCount = translateResult.translatedCount;
    }

    // Step 7: Calculate hot ranks
    await twitterActivities.calculateHotRanks();

    // Step 8: Update job status
    await twitterActivities.updateTwitterJobStatus(jobId, 'COMPLETED', {
      followingsCount,
      tweetsCount,
      translatedCount,
    });

    // Record dashboard activity
    await twitterActivities.recordTwitterDashboardActivity({
      status: 'SUCCESS',
      followingsCount,
      tweetsCount,
      jobId,
      triggeredBy,
    });

    return {
      success: true,
      jobId,
      followingsCount,
      tweetsCount,
      translatedCount,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    if (jobId) {
      await twitterActivities.updateTwitterJobStatus(
        jobId,
        'FAILED',
        { followingsCount, tweetsCount, translatedCount },
        errorMessage
      );

      await twitterActivities.recordTwitterDashboardActivity({
        status: 'FAILED',
        followingsCount,
        tweetsCount,
        jobId,
        triggeredBy,
        errorMessage,
      });
    }

    return {
      success: false,
      jobId: jobId || undefined,
      followingsCount,
      tweetsCount,
      translatedCount,
      error: errorMessage,
    };
  }
}
