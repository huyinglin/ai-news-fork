/**
 * Twitter Fetch Workflow
 *
 * Feature: Twitter Hot Tweets Integration
 *
 * Flow:
 * 1. Start job - STARTED
 * 2. Get settings - validate configuration
 * 3. Fetch followings - FETCHING_FOLLOWINGS
 * 4. Fetch tweets for each user - FETCHING_TWEETS
 * 5. Save to database - SAVING
 * 6. Translate tweets (optional) - TRANSLATING
 * 7. Calculate hot ranks - CALCULATING_RANKS
 * 8. Complete - COMPLETED
 */

import { proxyActivities, sleep } from '@temporalio/workflow';
import type {
  FetchFollowingsResult,
  FetchUserTweetsResult,
  ProcessedTwitterUser,
  SaveTweetsResult,
  TranslateTweetsResult,
  TweetFromAPI,
  TwitterFetchWorkflowParams,
  TwitterFetchWorkflowResult,
  TwitterProgressEventType,
  TwitterProgressStepStatus,
  TwitterPublishProgressInput,
  TwitterSettingsData,
} from '../interfaces/twitter';
import { TWITTER_CONSTANTS, TWITTER_STEP_NAMES } from '../interfaces/twitter';

// ============================================
// Constants
// ============================================

export const TWITTER_TOTAL_STEPS = 6;

// ============================================
// Activity Interface
// ============================================

interface TwitterActivities {
  getTwitterSettings: () => Promise<TwitterSettingsData>;
  startTwitterFetchJob: (
    triggeredBy: string
  ) => Promise<{ jobId: string; alreadyRunning: boolean }>;
  fetchFollowings: (input: { username: string; limit: number }) => Promise<FetchFollowingsResult>;
  fetchUserTweets: (input: {
    userId: string;
    username: string;
    limit: number;
  }) => Promise<FetchUserTweetsResult>;
  saveTweets: (input: {
    users: ProcessedTwitterUser[];
    tweets: TweetFromAPI[];
  }) => Promise<SaveTweetsResult>;
  translateTweets: (input: {
    tweetIds: string[];
    batchSize?: number;
  }) => Promise<TranslateTweetsResult>;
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
  publishTwitterProgress: (input: TwitterPublishProgressInput) => Promise<void>;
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

const twitterActivities = proxyActivities<TwitterActivities>({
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
// Helper Functions
// ============================================

/**
 * Helper to publish Twitter progress event
 */
async function publishProgressEvent(
  jobId: string,
  userId: string,
  type: TwitterProgressEventType,
  stepNumber: number,
  status: TwitterProgressStepStatus,
  message: string,
  detail?: TwitterPublishProgressInput['detail']
): Promise<void> {
  const stepName = TWITTER_STEP_NAMES[type as keyof typeof TWITTER_STEP_NAMES] ?? type;
  await twitterActivities.publishTwitterProgress({
    jobId,
    userId,
    type,
    step: {
      name: stepName,
      current: stepNumber,
      total: TWITTER_TOTAL_STEPS,
      status,
    },
    message,
    detail,
  });
}

// ============================================
// Workflow
// ============================================

/**
 * Twitter Fetch Workflow
 *
 * Fetches tweets from following list and saves to database.
 */
export async function twitterFetchWorkflow(
  params: TwitterFetchWorkflowParams
): Promise<TwitterFetchWorkflowResult> {
  const { jobId, triggeredBy } = params;

  let followingsCount = 0;
  let tweetsCount = 0;
  let translatedCount = 0;

  try {
    // Step 1: Publish STARTED event
    await publishProgressEvent(
      jobId,
      triggeredBy,
      'STARTED',
      0,
      'IN_PROGRESS',
      '正在初始化 Twitter 抓取任务...'
    );

    // Step 2: Get settings
    const settings = await twitterActivities.getTwitterSettings();

    if (!settings.targetUsername) {
      throw new Error('Twitter target username not configured. Please set up in settings.');
    }

    // Step 3: Fetch followings
    await publishProgressEvent(
      jobId,
      triggeredBy,
      'FETCHING_FOLLOWINGS',
      1,
      'IN_PROGRESS',
      `正在获取 @${settings.targetUsername} 的关注列表...`
    );

    const followingsResult = await twitterActivities.fetchFollowings({
      username: settings.targetUsername,
      limit: settings.maxFollowings,
    });

    followingsCount = followingsResult.users.length;

    await publishProgressEvent(
      jobId,
      triggeredBy,
      'FETCHING_FOLLOWINGS',
      1,
      'COMPLETED',
      `获取到 ${followingsCount} 个关注用户`
    );

    if (followingsCount === 0) {
      await publishProgressEvent(
        jobId,
        triggeredBy,
        'COMPLETED',
        TWITTER_TOTAL_STEPS,
        'COMPLETED',
        '抓取完成！没有找到关注用户'
      );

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
    await publishProgressEvent(
      jobId,
      triggeredBy,
      'FETCHING_TWEETS',
      2,
      'IN_PROGRESS',
      `正在获取 ${followingsCount} 个用户的推文...`
    );

    const allTweets: TweetFromAPI[] = [];

    for (let i = 0; i < followingsResult.users.length; i++) {
      const user = followingsResult.users[i];
      if (!user) continue;

      await publishProgressEvent(
        jobId,
        triggeredBy,
        'FETCHING_TWEETS',
        2,
        'IN_PROGRESS',
        `正在获取 @${user.username} 的推文 (${i + 1}/${followingsCount})`,
        { username: user.username }
      );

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
        await sleep(TWITTER_CONSTANTS.API_DELAY);
      }
    }

    await publishProgressEvent(
      jobId,
      triggeredBy,
      'FETCHING_TWEETS',
      2,
      'COMPLETED',
      `获取到 ${allTweets.length} 条推文`
    );

    // Step 5: Save to database
    await publishProgressEvent(
      jobId,
      triggeredBy,
      'SAVING',
      3,
      'IN_PROGRESS',
      '正在保存到数据库...'
    );

    const saveResult = await twitterActivities.saveTweets({
      users: followingsResult.users,
      tweets: allTweets,
    });

    tweetsCount = saveResult.newTweets;

    await publishProgressEvent(
      jobId,
      triggeredBy,
      'SAVING',
      3,
      'COMPLETED',
      `保存完成: 新增 ${saveResult.newTweets} 条, 更新 ${saveResult.updatedTweets} 条`
    );

    // Step 6: Translate tweets (optional)
    if (settings.enableTranslation && saveResult.newTweetIds.length > 0) {
      await publishProgressEvent(
        jobId,
        triggeredBy,
        'TRANSLATING',
        4,
        'IN_PROGRESS',
        `正在翻译 ${saveResult.newTweetIds.length} 条推文...`
      );

      const translateResult = await twitterActivities.translateTweets({
        tweetIds: saveResult.newTweetIds,
      });

      translatedCount = translateResult.translatedCount;

      await publishProgressEvent(
        jobId,
        triggeredBy,
        'TRANSLATING',
        4,
        'COMPLETED',
        `翻译完成: ${translatedCount} 条成功`
      );
    } else {
      await publishProgressEvent(jobId, triggeredBy, 'TRANSLATING', 4, 'COMPLETED', '跳过翻译');
    }

    // Step 7: Calculate hot ranks
    await publishProgressEvent(
      jobId,
      triggeredBy,
      'CALCULATING_RANKS',
      5,
      'IN_PROGRESS',
      '正在计算热度排名...'
    );

    const rankResult = await twitterActivities.calculateHotRanks();

    await publishProgressEvent(
      jobId,
      triggeredBy,
      'CALCULATING_RANKS',
      5,
      'COMPLETED',
      `更新了 ${rankResult.updated} 条推文的排名`
    );

    // Step 8: Complete
    await twitterActivities.updateTwitterJobStatus(jobId, 'COMPLETED', {
      followingsCount,
      tweetsCount,
      translatedCount,
    });

    await publishProgressEvent(
      jobId,
      triggeredBy,
      'COMPLETED',
      TWITTER_TOTAL_STEPS,
      'COMPLETED',
      `抓取完成！共处理 ${tweetsCount} 条推文`
    );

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
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    await publishProgressEvent(
      jobId,
      triggeredBy,
      'FAILED',
      0,
      'FAILED',
      `抓取失败: ${errorMessage}`,
      {
        error: errorMessage,
      }
    );

    await twitterActivities.updateTwitterJobStatus(
      jobId,
      'FAILED',
      {
        followingsCount,
        tweetsCount,
        translatedCount,
      },
      errorMessage
    );

    // Record dashboard activity for failure
    await twitterActivities.recordTwitterDashboardActivity({
      status: 'FAILED',
      followingsCount,
      tweetsCount,
      jobId,
      triggeredBy,
      errorMessage,
    });

    return {
      success: false,
      jobId,
      followingsCount,
      tweetsCount,
      translatedCount,
      errorMessage,
    };
  }
}
