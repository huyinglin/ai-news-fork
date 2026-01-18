/**
 * Twitter Activities
 * Feature: Twitter Hot Tweets Integration
 *
 * Activities for fetching Twitter following list and tweets via twitterapi.io
 */

import { createId } from '@paralleldrive/cuid2';
import { env } from '~/env';
import { getRedisPublisher } from '~/lib/progress-pubsub';
import { db } from '~/server/db';
import {
  type FetchFollowingsResult,
  type FetchUserTweetsResult,
  type ProcessedTwitterUser,
  type SaveTweetsResult,
  type TranslateTweetsResult,
  TWITTER_CONSTANTS,
  type TweetFromAPI,
  type TwitterProgressEventType,
  type TwitterPublishProgressInput,
  type TwitterSettingsData,
  type TwitterUserFromAPI,
} from '~/temporal/interfaces/twitter';

// ============================================
// Constants
// ============================================

const DASHSCOPE_API_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';

// ============================================
// Helper Functions
// ============================================

/**
 * Get API headers with authentication
 */
function getApiHeaders(): Record<string, string> {
  const apiKey = env.TWITTER_API_KEY;
  if (!apiKey) {
    throw new Error('TWITTER_API_KEY environment variable is not set');
  }
  return {
    'x-api-key': apiKey,
    'Content-Type': 'application/json',
  };
}

/**
 * Get Redis channel name for Twitter progress events
 */
export function getTwitterProgressChannel(jobId: string): string {
  return `twitter-progress:${jobId}`;
}

/**
 * Calculate hot rank based on engagement metrics
 */
function calculateHotRank(tweet: TweetFromAPI): number {
  // Weighted scoring: likes (1x), retweets (2x), replies (1.5x), views (0.001x)
  const score =
    tweet.likeCount * 1 +
    tweet.retweetCount * 2 +
    tweet.replyCount * 1.5 +
    (tweet.viewCount ?? 0) * 0.001;
  return Math.round(score);
}

// ============================================
// Activities
// ============================================

/**
 * Get Twitter settings from database
 */
export async function getTwitterSettings(): Promise<TwitterSettingsData> {
  const settings = await db.twitterSettings.findFirst();

  if (!settings) {
    // Return default settings
    return {
      id: 'singleton',
      targetUsername: null,
      maxFollowings: 50,
      tweetsPerUser: 5,
      syncEnabled: false,
      syncHour: 8,
      syncMinute: 0,
      enableTranslation: true,
    };
  }

  return {
    id: settings.id,
    targetUsername: settings.targetUsername,
    maxFollowings: settings.maxFollowings,
    tweetsPerUser: settings.tweetsPerUser,
    syncEnabled: settings.syncEnabled,
    syncHour: settings.syncHour,
    syncMinute: settings.syncMinute,
    enableTranslation: settings.enableTranslation,
  };
}

/**
 * Start a new Twitter fetch job
 * Uses transaction to prevent race conditions
 */
export async function startTwitterFetchJob(
  triggeredBy: string
): Promise<{ jobId: string; alreadyRunning: boolean }> {
  // Use transaction to atomically check and create job
  return await db.$transaction(async (tx) => {
    // Check for existing running job within transaction
    const runningJob = await tx.twitterFetchJob.findFirst({
      where: { status: 'IN_PROGRESS' },
    });

    if (runningJob) {
      return { jobId: runningJob.id, alreadyRunning: true };
    }

    // Create new job within same transaction
    const job = await tx.twitterFetchJob.create({
      data: {
        status: 'IN_PROGRESS',
        triggeredBy,
        startedAt: new Date(),
      },
    });

    return { jobId: job.id, alreadyRunning: false };
  });
}

/**
 * Fetch following list from Twitter API
 */
export async function fetchFollowings(input: {
  username: string;
  limit: number;
}): Promise<FetchFollowingsResult> {
  const users: ProcessedTwitterUser[] = [];
  let cursor: string | undefined;
  const headers = getApiHeaders();

  while (users.length < input.limit) {
    const url = new URL(`${TWITTER_CONSTANTS.API_BASE_URL}/twitter/user/followings`);
    url.searchParams.set('userName', input.username);
    if (cursor) url.searchParams.set('cursor', cursor);

    const response = await fetch(url.toString(), {
      headers,
      signal: AbortSignal.timeout(TWITTER_CONSTANTS.REQUEST_TIMEOUT),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Twitter API error: ${response.status} - ${errorText}`);
    }

    const data = (await response.json()) as {
      followings: TwitterUserFromAPI[];
      next_cursor?: string;
    };

    // Process and add users
    for (const user of data.followings) {
      if (users.length >= input.limit) break;
      users.push({
        twitterId: user.id,
        username: user.userName,
        displayName: user.name,
        profileImageUrl: user.profilePicture,
        description: user.description,
        followersCount: user.followers,
        followingCount: user.following,
      });
    }

    // Check for next page
    if (!data.next_cursor || data.followings.length === 0) break;
    cursor = data.next_cursor;

    // Add delay between requests
    await new Promise((resolve) => setTimeout(resolve, TWITTER_CONSTANTS.API_DELAY));
  }

  return {
    users: users.slice(0, input.limit),
    totalFetched: users.length,
  };
}

/**
 * Fetch user's recent tweets from Twitter API
 */
export async function fetchUserTweets(input: {
  userId: string;
  username: string;
  limit: number;
}): Promise<FetchUserTweetsResult> {
  const headers = getApiHeaders();

  const url = new URL(`${TWITTER_CONSTANTS.API_BASE_URL}/twitter/user/last_tweets`);
  url.searchParams.set('userId', input.userId);

  const response = await fetch(url.toString(), {
    headers,
    signal: AbortSignal.timeout(TWITTER_CONSTANTS.REQUEST_TIMEOUT),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Twitter API error: ${response.status} - ${errorText}`);
  }

  const responseData = (await response.json()) as {
    status?: string;
    code?: number;
    msg?: string;
    data?: {
      pin_tweet?: unknown;
      tweets?: TweetFromAPI[];
    };
    tweets?: TweetFromAPI[]; // fallback for different API response format
    has_next_page?: boolean;
    next_cursor?: string;
  };

  // API returns tweets in 'data.tweets' field
  // Ensure we always have an array
  let tweets: TweetFromAPI[] = [];
  if (responseData.data?.tweets && Array.isArray(responseData.data.tweets)) {
    tweets = responseData.data.tweets;
  } else if (Array.isArray(responseData.tweets)) {
    tweets = responseData.tweets;
  }

  console.log(`[fetchUserTweets] @${input.username} tweets count:`, tweets.length);

  return {
    tweets: tweets.slice(0, input.limit),
    userId: input.userId,
  };
}

/**
 * Save tweets and users to database
 * Optimized to use batch operations instead of N+1 queries
 */
export async function saveTweets(input: {
  users: ProcessedTwitterUser[];
  tweets: TweetFromAPI[];
}): Promise<SaveTweetsResult> {
  const newTweetIds: string[] = [];

  // Step 1: Batch fetch existing users by twitterId
  const userTwitterIds = input.users.map((u) => u.twitterId);
  const existingUsers = await db.twitterUser.findMany({
    where: { twitterId: { in: userTwitterIds } },
    select: { id: true, twitterId: true },
  });
  const existingUserMap = new Map(existingUsers.map((u) => [u.twitterId, u.id]));

  // Step 2: Batch upsert users using transaction
  const userUpsertResults = await db.$transaction(
    input.users.map((user) =>
      db.twitterUser.upsert({
        where: { twitterId: user.twitterId },
        create: {
          twitterId: user.twitterId,
          username: user.username,
          displayName: user.displayName,
          profileImageUrl: user.profileImageUrl,
          description: user.description,
          followersCount: user.followersCount,
          followingCount: user.followingCount,
        },
        update: {
          username: user.username,
          displayName: user.displayName,
          profileImageUrl: user.profileImageUrl,
          description: user.description,
          followersCount: user.followersCount,
          followingCount: user.followingCount,
          fetchedAt: new Date(),
        },
      })
    )
  );

  // Count new users (those not in the existing map)
  const newUsers = userUpsertResults.filter((u) => !existingUserMap.has(u.twitterId)).length;

  // Build user map with all users (including newly created ones)
  const allUserMap = new Map(userUpsertResults.map((u) => [u.twitterId, u.id]));

  // Step 3: Collect unique author IDs from tweets and ensure they exist
  const tweetAuthorIds = [...new Set(input.tweets.map((t) => t.author.id))];
  const missingAuthorIds = tweetAuthorIds.filter((id) => !allUserMap.has(id));

  if (missingAuthorIds.length > 0) {
    // Batch fetch existing authors that weren't in the users list
    const existingAuthors = await db.twitterUser.findMany({
      where: { twitterId: { in: missingAuthorIds } },
      select: { id: true, twitterId: true },
    });
    existingAuthors.forEach((a) => allUserMap.set(a.twitterId, a.id));

    // Create missing authors
    const stillMissingAuthorIds = missingAuthorIds.filter((id) => !allUserMap.has(id));
    if (stillMissingAuthorIds.length > 0) {
      const authorsToCreate = input.tweets
        .filter((t) => stillMissingAuthorIds.includes(t.author.id))
        .reduce((acc, t) => {
          if (!acc.has(t.author.id)) {
            acc.set(t.author.id, {
              twitterId: t.author.id,
              username: t.author.userName,
              displayName: t.author.name,
              profileImageUrl: t.author.profilePicture ?? undefined,
            });
          }
          return acc;
        }, new Map<
          string,
          { twitterId: string; username: string; displayName: string; profileImageUrl?: string }
        >());

      const createdAuthors = await db.$transaction(
        Array.from(authorsToCreate.values()).map((author) =>
          db.twitterUser.create({
            data: author,
          })
        )
      );

      createdAuthors.forEach((a) => allUserMap.set(a.twitterId, a.id));
    }
  }

  // Step 4: Batch fetch existing tweets by tweetId
  const tweetIds = input.tweets.map((t) => t.id);
  const existingTweets = await db.tweet.findMany({
    where: { tweetId: { in: tweetIds } },
    select: { id: true, tweetId: true },
  });
  const existingTweetMap = new Map(existingTweets.map((t) => [t.tweetId, t.id]));

  // Step 5: Separate tweets into updates and creates
  const tweetsToUpdate: Array<{ id: string; data: Parameters<typeof db.tweet.update>[0]['data'] }> =
    [];
  const tweetsToCreate: Array<Parameters<typeof db.tweet.create>[0]['data']> = [];

  for (const tweet of input.tweets) {
    const authorId = allUserMap.get(tweet.author.id);
    if (!authorId) {
      console.warn(`[saveTweets] Author not found for tweet ${tweet.id}, skipping`);
      continue;
    }

    const existingTweetId = existingTweetMap.get(tweet.id);

    if (existingTweetId) {
      tweetsToUpdate.push({
        id: existingTweetId,
        data: {
          text: tweet.text,
          likeCount: tweet.likeCount,
          retweetCount: tweet.retweetCount,
          replyCount: tweet.replyCount,
          viewCount: tweet.viewCount ?? 0,
          mediaUrls: tweet.media?.map((m) => m.url) ?? [],
          hotRank: calculateHotRank(tweet),
          fetchedAt: new Date(),
        },
      });
    } else {
      tweetsToCreate.push({
        tweetId: tweet.id,
        authorId,
        text: tweet.text,
        likeCount: tweet.likeCount,
        retweetCount: tweet.retweetCount,
        replyCount: tweet.replyCount,
        viewCount: tweet.viewCount ?? 0,
        mediaUrls: tweet.media?.map((m) => m.url) ?? [],
        hotRank: calculateHotRank(tweet),
        tweetedAt: new Date(tweet.createdAt),
      });
    }
  }

  // Step 6: Batch update existing tweets
  if (tweetsToUpdate.length > 0) {
    await db.$transaction(
      tweetsToUpdate.map((t) => db.tweet.update({ where: { id: t.id }, data: t.data }))
    );
  }

  // Step 7: Batch create new tweets
  if (tweetsToCreate.length > 0) {
    const createdTweets = await db.$transaction(
      tweetsToCreate.map((data) => db.tweet.create({ data }))
    );
    newTweetIds.push(...createdTweets.map((t) => t.id));
  }

  return {
    newTweets: tweetsToCreate.length,
    newTweetIds,
    updatedTweets: tweetsToUpdate.length,
    newUsers,
  };
}

/**
 * Translate tweets using LLM
 */
export async function translateTweets(input: {
  tweetIds: string[];
  batchSize?: number;
}): Promise<TranslateTweetsResult> {
  const apiKey = process.env.DASHSCOPE_API_KEY;
  if (!apiKey) {
    return { translatedCount: 0, failedCount: input.tweetIds.length };
  }

  let translatedCount = 0;
  let failedCount = 0;
  const batchSize = input.batchSize ?? TWITTER_CONSTANTS.TRANSLATION_BATCH_SIZE;

  // Process in batches
  for (let i = 0; i < input.tweetIds.length; i += batchSize) {
    const batch = input.tweetIds.slice(i, i + batchSize);

    // Fetch tweets
    const tweets = await db.tweet.findMany({
      where: { id: { in: batch } },
      select: { id: true, text: true },
    });

    // Translate each tweet
    for (const tweet of tweets) {
      try {
        const prompt = `请将以下 Twitter 推文翻译成中文，保持原文的语气和风格：

"${tweet.text}"

只返回翻译后的中文文本，不要其他内容。`;

        const response = await fetch(DASHSCOPE_API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: 'qwen-plus',
            messages: [
              { role: 'system', content: '你是一个专业的翻译助手，擅长翻译社交媒体内容。' },
              { role: 'user', content: prompt },
            ],
            temperature: 0.3,
            max_tokens: 500,
          }),
        });

        if (!response.ok) {
          failedCount++;
          continue;
        }

        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };

        const translatedText = data.choices?.[0]?.message?.content?.trim();

        if (translatedText) {
          await db.tweet.update({
            where: { id: tweet.id },
            data: { textCn: translatedText },
          });
          translatedCount++;
        } else {
          failedCount++;
        }
      } catch {
        failedCount++;
      }
    }

    // Add delay between batches
    if (i + batchSize < input.tweetIds.length) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  return { translatedCount, failedCount };
}

/**
 * Calculate and update hot ranks for all tweets
 * Optimized: Batch update all ranks in a single transaction
 */
export async function calculateHotRanks(): Promise<{ updated: number }> {
  // Get all tweets from last 24 hours
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  const tweets = await db.tweet.findMany({
    where: {
      tweetedAt: { gte: yesterday },
    },
    select: { id: true },
    orderBy: { hotRank: 'desc' },
  });

  if (tweets.length === 0) {
    return { updated: 0 };
  }

  // Batch update ranks in a single transaction
  await db.$transaction(
    tweets.map((tweet, index) =>
      db.tweet.update({
        where: { id: tweet.id },
        data: { hotRank: index + 1 },
      })
    )
  );

  return { updated: tweets.length };
}

/**
 * Update job status
 */
export async function updateTwitterJobStatus(
  jobId: string,
  status: 'COMPLETED' | 'FAILED',
  stats: {
    followingsCount: number;
    tweetsCount: number;
    translatedCount: number;
  },
  errorMessage?: string
): Promise<void> {
  await db.twitterFetchJob.update({
    where: { id: jobId },
    data: {
      status,
      followingsCount: stats.followingsCount,
      tweetsCount: stats.tweetsCount,
      translatedCount: stats.translatedCount,
      completedAt: new Date(),
      errorMessage,
    },
  });
}

/**
 * Publish progress event to Redis
 */
export async function publishTwitterProgress(input: TwitterPublishProgressInput): Promise<void> {
  const eventId = createId();
  const timestamp = new Date();

  const event = {
    id: eventId,
    jobId: input.jobId,
    userId: input.userId,
    type: input.type,
    step: input.step,
    message: input.message,
    detail: input.detail,
    timestamp,
  };

  // Publish to Redis
  const channel = getTwitterProgressChannel(input.jobId);
  const redis = getRedisPublisher();
  await redis.publish(channel, JSON.stringify(event));

  // Persist to database
  await db.twitterProgressEvent.create({
    data: {
      id: eventId,
      jobId: input.jobId,
      userId: input.userId,
      type: input.type as TwitterProgressEventType,
      stepName: input.step.name,
      stepCurrent: input.step.current,
      stepTotal: input.step.total,
      stepStatus: input.step.status as 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED',
      message: input.message,
      detail: input.detail as object | undefined,
      createdAt: timestamp,
    },
  });
}

/**
 * Record dashboard activity for Twitter fetch
 */
export async function recordTwitterDashboardActivity(input: {
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  followingsCount: number;
  tweetsCount: number;
  jobId: string;
  triggeredBy: string;
  errorMessage?: string;
}): Promise<void> {
  const title =
    input.status === 'FAILED' ? 'Twitter 推文抓取失败' : `获取了 ${input.tweetsCount} 条推文`;

  const summary =
    input.status === 'FAILED'
      ? (input.errorMessage ?? '未知错误')
      : `从 ${input.followingsCount} 个关注用户获取了最新推文`;

  await db.dashboardActivity.create({
    data: {
      type: 'TWITTER_FETCH',
      status: input.status,
      title,
      summary,
      itemCount: input.tweetsCount,
      contentType: 'twitter',
      sourceJobId: input.jobId,
      triggeredBy: input.triggeredBy,
      errorMessage: input.status === 'FAILED' ? input.errorMessage : undefined,
    },
  });
}
