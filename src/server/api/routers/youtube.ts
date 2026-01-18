/**
 * YouTube Video Router
 * Feature: 009-youtube-analysis
 *
 * Provides tRPC endpoints for YouTube channel management and video analysis
 */

import { createId } from '@paralleldrive/cuid2';
import { TRPCError, tracked } from '@trpc/server';
import { z } from 'zod';
import { getRedisSubscriber } from '~/lib/progress-pubsub';
import {
  addChannelInputSchema,
  cancelProcessingInputSchema,
  getProgressHistoryInputSchema,
  getVideoInputSchema,
  listChannelsInputSchema,
  listVideosInputSchema,
  processVideoInputSchema,
  removeChannelInputSchema,
  subscribeProgressInputSchema,
  syncChannelInputSchema,
  updateSettingsInputSchema,
  type YouTubeProgressEvent,
} from '~/server/api/schemas/youtube';
import { createTRPCRouter, protectedProcedure } from '~/server/api/trpc';
import { getTemporalClient, getWorkflowId, TASK_QUEUES } from '~/server/temporal-client';
import { SCHEDULE_IDS } from '~/temporal/schedules';
import { getYouTubeProgressChannel } from '~/workers/node/activities/youtube';

// Timezone offset map (hours from UTC)
const TIMEZONE_OFFSETS: Record<string, number> = {
  'Asia/Shanghai': 8,
  'Asia/Tokyo': 9,
  'Asia/Singapore': 8,
  'America/New_York': -5,
  'America/Los_Angeles': -8,
  'Europe/London': 0,
  UTC: 0,
};

/**
 * Convert local hour and timezone to UTC hour for cron expression
 */
function getUtcHourFromLocal(localHour: number, timezone: string): number {
  const offset = TIMEZONE_OFFSETS[timezone] ?? 0;
  let utcHour = localHour - offset;
  // Handle day wraparound
  if (utcHour < 0) utcHour += 24;
  if (utcHour >= 24) utcHour -= 24;
  return utcHour;
}

// YouTube Data API helper
async function fetchYouTubeChannelInfo(channelIdOrUrl: string): Promise<{
  channelId: string;
  channelName: string;
  channelUrl: string;
  thumbnailUrl: string | null;
  description: string | null;
  subscriberCount: number | null;
  videoCount: number | null;
}> {
  const apiKey = process.env.YOUTUBE_API_KEY;

  if (!apiKey) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'YouTube API 密钥未配置',
    });
  }

  // Extract channel ID from URL if needed
  let channelId = channelIdOrUrl;

  // Handle various URL formats
  if (channelIdOrUrl.includes('youtube.com')) {
    const url = new URL(channelIdOrUrl);
    const pathParts = url.pathname.split('/').filter(Boolean);

    if (pathParts[0] === 'channel') {
      channelId = pathParts[1] ?? channelIdOrUrl;
    } else if (pathParts[0]?.startsWith('@')) {
      channelId = pathParts[0];
    } else if (pathParts[0] === 'c' || pathParts[0] === 'user') {
      channelId = `@${pathParts[1]}`;
    }
  }

  // If it's a handle (@username), resolve to channel ID
  if (channelId.startsWith('@')) {
    const searchResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=${encodeURIComponent(channelId)}&key=${apiKey}`,
      { signal: AbortSignal.timeout(10000) }
    );

    if (!searchResponse.ok) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: `无法解析频道: ${channelIdOrUrl}`,
      });
    }

    const searchData = (await searchResponse.json()) as {
      items?: Array<{ id?: { channelId?: string } }>;
    };

    if (!searchData.items?.[0]?.id?.channelId) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: `未找到频道: ${channelIdOrUrl}`,
      });
    }

    channelId = searchData.items[0].id.channelId;
  }

  // Fetch channel details
  const response = await fetch(
    `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${channelId}&key=${apiKey}`,
    { signal: AbortSignal.timeout(10000) }
  );

  if (!response.ok) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: `YouTube API 错误: ${response.status}`,
    });
  }

  const data = (await response.json()) as {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        description?: string;
        customUrl?: string;
        thumbnails?: { high?: { url?: string } };
      };
      statistics?: {
        subscriberCount?: string;
        videoCount?: string;
      };
    }>;
  };

  const channel = data.items?.[0];

  if (!channel) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: `未找到频道: ${channelIdOrUrl}`,
    });
  }

  return {
    channelId: channel.id,
    channelName: channel.snippet?.title ?? 'Unknown',
    channelUrl: `https://www.youtube.com/channel/${channel.id}`,
    thumbnailUrl: channel.snippet?.thumbnails?.high?.url ?? null,
    description: channel.snippet?.description ?? null,
    subscriberCount: channel.statistics?.subscriberCount
      ? parseInt(channel.statistics.subscriberCount, 10)
      : null,
    videoCount: channel.statistics?.videoCount ? parseInt(channel.statistics.videoCount, 10) : null,
  };
}

export const youtubeRouter = createTRPCRouter({
  // ============================================
  // Channel Management
  // ============================================

  /**
   * Add a YouTube channel
   */
  addChannel: protectedProcedure.input(addChannelInputSchema).mutation(async ({ ctx, input }) => {
    const { channelIdOrUrl } = input;

    // Fetch channel info from YouTube API
    const channelInfo = await fetchYouTubeChannelInfo(channelIdOrUrl);

    // Check if channel already exists
    const existing = await ctx.db.youTubeChannel.findUnique({
      where: { channelId: channelInfo.channelId },
    });

    if (existing) {
      // Reactivate if inactive
      if (!existing.isActive) {
        const updated = await ctx.db.youTubeChannel.update({
          where: { id: existing.id },
          data: { isActive: true, ...channelInfo },
        });
        return { channel: updated, reactivated: true };
      }

      throw new TRPCError({
        code: 'CONFLICT',
        message: '该频道已添加',
      });
    }

    // Create new channel
    const channel = await ctx.db.youTubeChannel.create({
      data: channelInfo,
    });

    return { channel, reactivated: false };
  }),

  /**
   * List all channels
   */
  listChannels: protectedProcedure.input(listChannelsInputSchema).query(async ({ ctx, input }) => {
    const { cursor, pageSize, isActive } = input;

    const where = isActive !== undefined ? { isActive } : {};

    const items = await ctx.db.youTubeChannel.findMany({
      where,
      take: pageSize + 1,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { videos: true } },
      },
    });

    let nextCursor: string | undefined;
    if (items.length > pageSize) {
      const nextItem = items.pop();
      nextCursor = nextItem?.id;
    }

    const total = await ctx.db.youTubeChannel.count({ where });

    return {
      items: items.map((item) => ({
        ...item,
        videoCount: item._count.videos,
      })),
      nextCursor,
      total,
    };
  }),

  /**
   * Remove a channel (soft delete)
   */
  removeChannel: protectedProcedure
    .input(removeChannelInputSchema)
    .mutation(async ({ ctx, input }) => {
      const { channelId } = input;

      const channel = await ctx.db.youTubeChannel.findUnique({
        where: { id: channelId },
      });

      if (!channel) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: '频道不存在',
        });
      }

      // Soft delete by setting isActive to false
      await ctx.db.youTubeChannel.update({
        where: { id: channelId },
        data: { isActive: false },
      });

      return { success: true };
    }),

  /**
   * Sync channel videos
   */
  syncChannel: protectedProcedure.input(syncChannelInputSchema).mutation(async ({ ctx, input }) => {
    const { channelId, maxVideos } = input;

    const channel = await ctx.db.youTubeChannel.findUnique({
      where: { id: channelId },
    });

    if (!channel) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: '频道不存在',
      });
    }

    const apiKey = process.env.YOUTUBE_API_KEY;

    if (!apiKey) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'YouTube API 密钥未配置',
      });
    }

    // Fetch recent videos from channel
    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${channel.channelId}&maxResults=${maxVideos}&order=date&type=video&key=${apiKey}`,
      { signal: AbortSignal.timeout(30000) }
    );

    if (!response.ok) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: `YouTube API 错误: ${response.status}`,
      });
    }

    const data = (await response.json()) as {
      items?: Array<{
        id?: { videoId?: string };
        snippet?: {
          title?: string;
          description?: string;
          thumbnails?: { high?: { url?: string } };
          publishedAt?: string;
        };
      }>;
    };

    const videoIds = data.items?.map((item) => item.id?.videoId).filter(Boolean) as string[];

    if (!videoIds.length) {
      return { syncedCount: 0, newCount: 0 };
    }

    // Fetch video details (duration, view count, etc.)
    const detailsResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,statistics&id=${videoIds.join(',')}&key=${apiKey}`,
      { signal: AbortSignal.timeout(30000) }
    );

    const detailsData = (await detailsResponse.json()) as {
      items?: Array<{
        id: string;
        contentDetails?: { duration?: string };
        statistics?: { viewCount?: string; likeCount?: string };
      }>;
    };

    const detailsMap = new Map(detailsData.items?.map((item) => [item.id, item]));

    // Parse ISO 8601 duration to seconds
    function parseDuration(duration: string): number {
      const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
      if (!match) return 0;
      const hours = parseInt(match[1] ?? '0', 10);
      const minutes = parseInt(match[2] ?? '0', 10);
      const seconds = parseInt(match[3] ?? '0', 10);
      return hours * 3600 + minutes * 60 + seconds;
    }

    let newCount = 0;

    // Upsert videos
    for (const item of data.items ?? []) {
      const videoId = item.id?.videoId;
      if (!videoId) continue;

      const details = detailsMap.get(videoId);

      const existing = await ctx.db.youTubeVideo.findUnique({
        where: { youtubeVideoId: videoId },
      });

      const videoData = {
        title: item.snippet?.title ?? 'Untitled',
        description: item.snippet?.description ?? null,
        thumbnailUrl: item.snippet?.thumbnails?.high?.url ?? null,
        publishedAt: item.snippet?.publishedAt ? new Date(item.snippet.publishedAt) : null,
        duration: details?.contentDetails?.duration
          ? parseDuration(details.contentDetails.duration)
          : null,
        viewCount: details?.statistics?.viewCount
          ? parseInt(details.statistics.viewCount, 10)
          : null,
        likeCount: details?.statistics?.likeCount
          ? parseInt(details.statistics.likeCount, 10)
          : null,
        channelId: channel.id,
      };

      if (existing) {
        await ctx.db.youTubeVideo.update({
          where: { id: existing.id },
          data: videoData,
        });
      } else {
        await ctx.db.youTubeVideo.create({
          data: {
            youtubeVideoId: videoId,
            ...videoData,
          },
        });
        newCount++;
      }
    }

    // Update channel sync time
    await ctx.db.youTubeChannel.update({
      where: { id: channelId },
      data: { lastSyncAt: new Date() },
    });

    return { syncedCount: videoIds.length, newCount };
  }),

  // ============================================
  // Video Operations
  // ============================================

  /**
   * List videos with pagination and filters
   */
  listVideos: protectedProcedure.input(listVideosInputSchema).query(async ({ ctx, input }) => {
    const { channelId, status, cursor, pageSize, sortBy, sortOrder } = input;

    const items = await ctx.db.youTubeVideo.findMany({
      where: {
        ...(channelId && { channelId }),
        ...(status && {
          status: status as 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELED',
        }),
      },
      take: pageSize + 1,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy: { [sortBy]: sortOrder },
      include: {
        channel: { select: { channelName: true, thumbnailUrl: true } },
      },
    });

    let nextCursor: string | undefined;
    if (items.length > pageSize) {
      const nextItem = items.pop();
      nextCursor = nextItem?.id;
    }

    const total = await ctx.db.youTubeVideo.count({
      where: {
        ...(channelId && { channelId }),
        ...(status && {
          status: status as 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELED',
        }),
      },
    });

    return {
      items: items.map((item) => ({
        id: item.id,
        youtubeVideoId: item.youtubeVideoId,
        title: item.title,
        titleCn: item.titleCn,
        description: item.description,
        thumbnailUrl: item.thumbnailUrl,
        duration: item.duration,
        publishedAt: item.publishedAt,
        viewCount: item.viewCount,
        likeCount: item.likeCount,
        status: item.status,
        hasCaptions: item.hasCaptions,
        channelId: item.channelId,
        channelName: item.channel.channelName,
        channelThumbnailUrl: item.channel.thumbnailUrl,
        keyPoints: item.keyPoints as string[] | null,
        summaryCn: item.summaryCn,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })),
      nextCursor,
      total,
    };
  }),

  /**
   * Get video details
   */
  getVideo: protectedProcedure.input(getVideoInputSchema).query(async ({ ctx, input }) => {
    const { videoId } = input;

    const video = await ctx.db.youTubeVideo.findUnique({
      where: { id: videoId },
      include: {
        channel: { select: { channelName: true, channelUrl: true } },
        processingJobs: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!video) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: '视频不存在',
      });
    }

    return {
      ...video,
      channelName: video.channel.channelName,
      channelUrl: video.channel.channelUrl,
      latestJob: video.processingJobs[0] ?? null,
    };
  }),

  /**
   * Process a video (start AI analysis)
   */
  processVideo: protectedProcedure
    .input(processVideoInputSchema)
    .mutation(async ({ ctx, input }) => {
      const { videoId, forceReprocess } = input;

      const video = await ctx.db.youTubeVideo.findUnique({
        where: { id: videoId },
        include: { channel: true },
      });

      if (!video) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: '视频不存在',
        });
      }

      // Check if already completed
      if (video.status === 'COMPLETED' && !forceReprocess) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: '该视频已处理完成，如需重新处理请勾选强制重处理',
        });
      }

      // Check if already processing
      if (video.status === 'RUNNING') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: '该视频正在处理中',
        });
      }

      // Create job record first to get jobId for progress tracking
      const job = await ctx.db.youTubeVideoJob.create({
        data: {
          video: { connect: { id: video.id } },
          status: 'PENDING',
        },
      });

      // Update video status
      await ctx.db.youTubeVideo.update({
        where: { id: video.id },
        data: { status: 'RUNNING' },
      });

      // Start Temporal workflow
      const temporal = await getTemporalClient();
      const workflowId = getWorkflowId('youtube-process', video.id);

      try {
        await temporal.workflow.start('youtubeProcessingWorkflow', {
          workflowId,
          taskQueue: TASK_QUEUES.NODE,
          args: [
            {
              videoId: video.id,
              youtubeVideoId: video.youtubeVideoId,
              title: video.title,
              description: video.description ?? undefined,
              duration: video.duration,
              userId: ctx.session.user.id,
              jobId: job.id,
              forceReprocess,
            },
          ],
        });

        // Update job status
        await ctx.db.youTubeVideoJob.update({
          where: { id: job.id },
          data: {
            status: 'IN_PROGRESS',
            startedAt: new Date(),
          },
        });

        return {
          jobId: job.id,
          workflowId,
          message: '视频处理已开始',
        };
      } catch (error) {
        // Rollback job and video status on failure
        await ctx.db.youTubeVideoJob.update({
          where: { id: job.id },
          data: {
            status: 'FAILED',
            errorMessage: error instanceof Error ? error.message : String(error),
          },
        });
        await ctx.db.youTubeVideo.update({
          where: { id: video.id },
          data: { status: 'FAILED' },
        });

        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: `启动处理失败: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }),

  /**
   * Cancel video processing
   */
  cancelProcessing: protectedProcedure
    .input(cancelProcessingInputSchema)
    .mutation(async ({ ctx, input }) => {
      const { jobId } = input;

      const job = await ctx.db.youTubeVideoJob.findUnique({
        where: { id: jobId },
      });

      if (!job) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: '处理任务不存在',
        });
      }

      if (job.status !== 'IN_PROGRESS') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: '只能取消进行中的任务',
        });
      }

      // Update job status
      await ctx.db.youTubeVideoJob.update({
        where: { id: jobId },
        data: { status: 'CANCELED' },
      });

      // Update video status
      await ctx.db.youTubeVideo.update({
        where: { id: job.youtubeVideoId },
        data: { status: 'CANCELED' },
      });

      return { success: true };
    }),

  // ============================================
  // Progress Subscription
  // ============================================

  /**
   * Subscribe to processing progress (SSE)
   */
  subscribeProgress: protectedProcedure
    .input(subscribeProgressInputSchema)
    .subscription(async function* ({ ctx, input, signal }) {
      const { jobId, lastEventId } = input;

      // First, yield any missed events from database
      if (lastEventId) {
        const missedEvents = await ctx.db.youTubeJobEvent.findMany({
          where: {
            jobId,
            id: { gt: lastEventId },
          },
          orderBy: { createdAt: 'asc' },
        });

        for (const event of missedEvents) {
          yield tracked(event.id, {
            id: event.id,
            jobId: event.jobId,
            step: event.step,
            stepStatus: event.stepStatus,
            message: event.message,
            detail: event.detail,
            timestamp: event.createdAt,
          } as YouTubeProgressEvent);
        }
      }

      // Subscribe to Redis for real-time updates
      const subscriber = getRedisSubscriber();
      const channel = getYouTubeProgressChannel(jobId);

      const messageQueue: YouTubeProgressEvent[] = [];
      let resolver: (() => void) | null = null;
      let isComplete = false;

      const messageHandler = (ch: string, message: string) => {
        if (ch === channel) {
          try {
            const event = JSON.parse(message) as YouTubeProgressEvent;
            event.id = createId();
            messageQueue.push(event);
            if (resolver) {
              resolver();
              resolver = null;
            }
          } catch (error) {
            console.error('[YouTube Progress] Failed to parse message:', error);
          }
        }
      };

      const abortHandler = () => {
        isComplete = true;
        if (resolver) {
          resolver();
          resolver = null;
        }
      };

      try {
        subscriber.on('message', messageHandler);
        await subscriber.subscribe(channel);
        signal?.addEventListener('abort', abortHandler);

        while (!isComplete && !signal?.aborted) {
          if (messageQueue.length > 0) {
            const event = messageQueue.shift()!;
            yield tracked(event.id, event);

            // Check for terminal events
            if (event.stepStatus === 'COMPLETED' || event.stepStatus === 'FAILED') {
              if (event.step === 'CLEANUP' || event.step === 'SAVING') {
                break;
              }
            }
          } else {
            await new Promise<void>((resolve) => {
              resolver = resolve;
              setTimeout(() => {
                if (resolver) {
                  resolver();
                  resolver = null;
                }
              }, 1000);
            });
          }
        }
      } finally {
        signal?.removeEventListener('abort', abortHandler);
        subscriber.off('message', messageHandler);
        await subscriber.unsubscribe(channel);
        await subscriber.quit();
      }
    }),

  /**
   * Get progress history for a job
   */
  getProgressHistory: protectedProcedure
    .input(getProgressHistoryInputSchema)
    .query(async ({ ctx, input }) => {
      const { jobId, limit } = input;

      const events = await ctx.db.youTubeJobEvent.findMany({
        where: { jobId },
        orderBy: { createdAt: 'asc' },
        take: limit,
      });

      return { events };
    }),

  // ============================================
  // Settings & Stats
  // ============================================

  /**
   * Get global YouTube settings
   */
  getSettings: protectedProcedure.query(async ({ ctx }) => {
    let settings = await ctx.db.youTubeGlobalSettings.findFirst();

    if (!settings) {
      settings = await ctx.db.youTubeGlobalSettings.create({
        data: { id: 'singleton' },
      });
    }

    return settings;
  }),

  /**
   * Update global YouTube settings
   */
  updateSettings: protectedProcedure
    .input(updateSettingsInputSchema)
    .mutation(async ({ ctx, input }) => {
      const settings = await ctx.db.youTubeGlobalSettings.upsert({
        where: { id: 'singleton' },
        create: { id: 'singleton', ...input },
        update: input,
      });

      // Update Temporal schedule based on settings
      try {
        const client = await getTemporalClient();
        const scheduleId = SCHEDULE_IDS.YOUTUBE_DAILY_SYNC;
        const handle = client.schedule.getHandle(scheduleId);

        if (input.autoFetchEnabled) {
          // Calculate UTC hour from local time
          const utcHour = getUtcHourFromLocal(
            input.syncHour ?? settings.syncHour,
            input.syncTimezone ?? settings.syncTimezone
          );
          const cronExpression = `0 ${utcHour} * * *`;

          try {
            // Try to update existing schedule
            await handle.update((prev) => ({
              ...prev,
              spec: {
                cronExpressions: [cronExpression],
                jitter: '1800s', // 30 minutes jitter
              },
              action: {
                type: 'startWorkflow' as const,
                workflowType: 'youtubeDailySyncWorkflow',
                taskQueue: TASK_QUEUES.NODE,
                args: [{ triggeredBy: 'schedule' }],
              },
            }));
            // Unpause if it was paused
            await handle.unpause('Settings updated');
            console.log(`Updated YouTube sync schedule: ${cronExpression} UTC`);
          } catch {
            // Schedule doesn't exist, create it
            await client.schedule.create({
              scheduleId,
              spec: {
                cronExpressions: [cronExpression],
                jitter: '1800s',
              },
              action: {
                type: 'startWorkflow',
                workflowType: 'youtubeDailySyncWorkflow',
                taskQueue: TASK_QUEUES.NODE,
                args: [{ triggeredBy: 'schedule' }],
              },
              policies: {
                overlap: 'SKIP',
                catchupWindow: '1h',
              },
            });
            console.log(`Created YouTube sync schedule: ${cronExpression} UTC`);
          }
        } else {
          // Auto fetch disabled, pause the schedule
          try {
            await handle.pause('Auto fetch disabled by user');
            console.log('Paused YouTube sync schedule');
          } catch {
            // Schedule doesn't exist, nothing to pause
          }
        }
      } catch (error) {
        console.error('Failed to update Temporal schedule:', error);
        // Don't throw - settings are saved, schedule update is best-effort
      }

      return settings;
    }),

  /**
   * Get YouTube stats
   */
  getStats: protectedProcedure.query(async ({ ctx }) => {
    const [
      totalChannels,
      activeChannels,
      totalVideos,
      processedVideos,
      pendingVideos,
      failedVideos,
      runningJobs,
    ] = await Promise.all([
      ctx.db.youTubeChannel.count(),
      ctx.db.youTubeChannel.count({ where: { isActive: true } }),
      ctx.db.youTubeVideo.count(),
      ctx.db.youTubeVideo.count({ where: { status: 'COMPLETED' } }),
      ctx.db.youTubeVideo.count({ where: { status: 'PENDING' } }),
      ctx.db.youTubeVideo.count({ where: { status: 'FAILED' } }),
      ctx.db.youTubeVideoJob.count({ where: { status: 'IN_PROGRESS' } }),
    ]);

    return {
      totalChannels,
      activeChannels,
      totalVideos,
      processedVideos,
      pendingVideos,
      failedVideos,
      runningJobs,
    };
  }),

  // ============================================
  // Sync Logs & Batch Processing
  // ============================================

  /**
   * Get sync logs with channel details
   */
  getSyncLogs: protectedProcedure
    .input(
      z.object({
        limit: z.number().min(1).max(50).default(20),
        cursor: z.string().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const logs = await ctx.db.youTubeSyncLog.findMany({
        take: input.limit + 1,
        cursor: input.cursor ? { id: input.cursor } : undefined,
        orderBy: { startedAt: 'desc' },
        include: {
          channelLogs: {
            orderBy: { createdAt: 'asc' },
          },
          processingBatch: {
            select: {
              id: true,
              status: true,
              totalVideos: true,
              completedVideos: true,
              failedVideos: true,
              totalCost: true,
              totalInputTokens: true,
              totalOutputTokens: true,
              peakConcurrency: true,
              rateLimitHits: true,
            },
          },
        },
      });

      let nextCursor: string | undefined;
      if (logs.length > input.limit) {
        const nextItem = logs.pop();
        nextCursor = nextItem?.id;
      }

      return { logs, nextCursor };
    }),

  /**
   * Get single sync log details
   */
  getSyncLogDetail: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      return ctx.db.youTubeSyncLog.findUnique({
        where: { id: input.id },
        include: {
          channelLogs: {
            orderBy: { createdAt: 'asc' },
          },
          processingBatch: {
            include: {
              queueItems: {
                include: {
                  video: {
                    select: {
                      id: true,
                      youtubeVideoId: true,
                      title: true,
                      duration: true,
                      thumbnailUrl: true,
                    },
                  },
                },
                orderBy: { createdAt: 'asc' },
              },
            },
          },
        },
      });
    }),

  /**
   * Get LLM call logs for a video
   */
  getVideoLLMCalls: protectedProcedure
    .input(z.object({ videoId: z.string() }))
    .query(async ({ ctx, input }) => {
      return ctx.db.youTubeLLMCallLog.findMany({
        where: { videoId: input.videoId },
        orderBy: { createdAt: 'asc' },
      });
    }),

  /**
   * Get batch processing stats
   */
  getBatchStats: protectedProcedure
    .input(z.object({ batchId: z.string() }))
    .query(async ({ ctx, input }) => {
      const batch = await ctx.db.youTubeProcessingBatch.findUnique({
        where: { id: input.batchId },
      });

      if (!batch) return null;

      // Get LLM call stats
      const llmStats = await ctx.db.youTubeLLMCallLog.groupBy({
        by: ['step', 'model'],
        where: { batchId: input.batchId },
        _sum: {
          inputTokens: true,
          outputTokens: true,
          totalTokens: true,
          estimatedCost: true,
        },
        _avg: {
          latencyMs: true,
        },
        _count: true,
      });

      return {
        batch,
        llmStats,
      };
    }),
});
