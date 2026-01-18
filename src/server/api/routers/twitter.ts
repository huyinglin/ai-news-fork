/**
 * Twitter Router
 * Feature: Twitter Hot Tweets Integration
 *
 * Provides tRPC endpoints for browsing and managing Twitter tweets
 */

import { TRPCError, tracked } from '@trpc/server';
import { getRedisPublisher, getRedisSubscriber } from '~/lib/progress-pubsub';
import {
  getProgressHistoryInputSchema,
  getTweetDetailInputSchema,
  listTweetsInputSchema,
  searchTweetsInputSchema,
  subscribeProgressInputSchema,
  updateSettingsInputSchema,
} from '~/server/api/schemas/twitter';
import { createTRPCRouter, protectedProcedure } from '~/server/api/trpc';
import { getTemporalClient, getWorkflowId, TASK_QUEUES } from '~/server/temporal-client';
import type { TwitterProgressEvent } from '~/temporal/interfaces/twitter';
import { getTwitterProgressChannel } from '~/workers/node/activities/twitter';

// ============================================
// Helper Functions
// ============================================

/**
 * Subscribe to Twitter channel and yield messages as an async generator
 */
async function* subscribeToTwitterChannel(
  channel: string,
  signal: AbortSignal
): AsyncGenerator<TwitterProgressEvent> {
  const subscriber = getRedisSubscriber();
  const messageQueue: TwitterProgressEvent[] = [];
  let resolver: (() => void) | null = null;
  let isComplete = false;

  const messageHandler = (ch: string, message: string) => {
    if (ch === channel) {
      try {
        const event = JSON.parse(message) as TwitterProgressEvent;
        if (typeof event.timestamp === 'string') {
          event.timestamp = new Date(event.timestamp);
        }
        messageQueue.push(event);
        if (resolver) {
          resolver();
          resolver = null;
        }
      } catch (error) {
        console.error('[Twitter Progress Pub/Sub] Failed to parse message:', error);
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
    signal.addEventListener('abort', abortHandler);

    while (!isComplete && !signal.aborted) {
      if (messageQueue.length > 0) {
        const event = messageQueue.shift()!;
        yield event;

        if (event.type === 'COMPLETED' || event.type === 'FAILED') {
          break;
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
    signal.removeEventListener('abort', abortHandler);
    subscriber.off('message', messageHandler);
    await subscriber.unsubscribe(channel);
    await subscriber.quit();
  }
}

/**
 * Check if Redis is healthy
 */
async function isRedisHealthy(): Promise<boolean> {
  try {
    const pub = getRedisPublisher();
    const result = await pub.ping();
    return result === 'PONG';
  } catch {
    return false;
  }
}

// ============================================
// Router
// ============================================

export const twitterRouter = createTRPCRouter({
  /**
   * List tweets with cursor-based pagination
   */
  list: protectedProcedure.input(listTweetsInputSchema).query(async ({ ctx, input }) => {
    const { cursor, pageSize, sortBy, sortOrder } = input;

    // Build order by clause
    const orderBy: Record<string, 'asc' | 'desc'> = {
      [sortBy]: sortOrder,
    };

    // For hotRank sorting, use ascending order for rank (lower = better)
    if (sortBy === 'hotRank') {
      orderBy.hotRank = sortOrder === 'desc' ? 'asc' : 'desc';
    }

    const items = await ctx.db.tweet.findMany({
      take: pageSize + 1,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy,
      include: {
        author: {
          select: {
            id: true,
            twitterId: true,
            username: true,
            displayName: true,
            profileImageUrl: true,
          },
        },
      },
    });

    // Determine next cursor
    let nextCursor: string | undefined;
    if (items.length > pageSize) {
      const nextItem = items.pop();
      nextCursor = nextItem?.id;
    }

    // Get total count
    const total = await ctx.db.tweet.count();

    return {
      items,
      nextCursor,
      total,
    };
  }),

  /**
   * Search tweets with keyword and filters
   */
  search: protectedProcedure.input(searchTweetsInputSchema).query(async ({ ctx, input }) => {
    const { keyword, username, startDate, endDate, page, pageSize } = input;

    // Build where clause
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = {};

    if (keyword) {
      where.OR = [
        { text: { contains: keyword, mode: 'insensitive' } },
        { textCn: { contains: keyword, mode: 'insensitive' } },
      ];
    }

    if (username) {
      where.author = {
        username: { contains: username, mode: 'insensitive' },
      };
    }

    if (startDate || endDate) {
      where.tweetedAt = {};
      if (startDate) {
        where.tweetedAt.gte = new Date(startDate);
      }
      if (endDate) {
        where.tweetedAt.lte = new Date(endDate);
      }
    }

    const skip = (page - 1) * pageSize;

    const [items, total] = await Promise.all([
      ctx.db.tweet.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { hotRank: 'asc' },
        include: {
          author: {
            select: {
              id: true,
              twitterId: true,
              username: true,
              displayName: true,
              profileImageUrl: true,
            },
          },
        },
      }),
      ctx.db.tweet.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }),

  /**
   * Get tweet detail by ID
   */
  getDetail: protectedProcedure.input(getTweetDetailInputSchema).query(async ({ ctx, input }) => {
    const item = await ctx.db.tweet.findUnique({
      where: { id: input.id },
      include: {
        author: true,
      },
    });

    if (!item) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Tweet not found',
      });
    }

    return item;
  }),

  /**
   * Get latest fetch job status
   */
  getLatestJob: protectedProcedure.query(async ({ ctx }) => {
    const job = await ctx.db.twitterFetchJob.findFirst({
      orderBy: { startedAt: 'desc' },
    });

    if (!job) {
      return null;
    }

    return {
      id: job.id,
      status: job.status,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      followingsCount: job.followingsCount,
      tweetsCount: job.tweetsCount,
      translatedCount: job.translatedCount,
      errorMessage: job.errorMessage,
    };
  }),

  /**
   * Get Twitter statistics
   */
  stats: protectedProcedure.query(async ({ ctx }) => {
    const [totalTweets, totalUsers, todayTweets, latestJob] = await Promise.all([
      ctx.db.tweet.count(),
      ctx.db.twitterUser.count(),
      ctx.db.tweet.count({
        where: {
          fetchedAt: {
            gte: new Date(new Date().setHours(0, 0, 0, 0)),
          },
        },
      }),
      ctx.db.twitterFetchJob.findFirst({
        where: { status: 'COMPLETED' },
        orderBy: { completedAt: 'desc' },
      }),
    ]);

    return {
      totalTweets,
      totalUsers,
      todayTweets,
      lastFetchedAt: latestJob?.completedAt ?? null,
    };
  }),

  /**
   * Get Twitter settings
   */
  getSettings: protectedProcedure.query(async ({ ctx }) => {
    let settings = await ctx.db.twitterSettings.findFirst();

    if (!settings) {
      settings = await ctx.db.twitterSettings.create({
        data: {
          id: 'singleton',
          targetUsername: null,
          maxFollowings: 50,
          tweetsPerUser: 5,
          syncEnabled: false,
          syncHour: 8,
          syncMinute: 0,
          enableTranslation: true,
        },
      });
    }

    // Get last completed job time
    const lastJob = await ctx.db.twitterFetchJob.findFirst({
      where: { status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
    });

    // Calculate next scheduled time
    let nextScheduledAt: Date | null = null;
    if (settings.syncEnabled) {
      const now = new Date();
      nextScheduledAt = new Date(now);
      nextScheduledAt.setHours(settings.syncHour, settings.syncMinute, 0, 0);
      if (nextScheduledAt <= now) {
        nextScheduledAt.setDate(nextScheduledAt.getDate() + 1);
      }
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
      lastFetchedAt: lastJob?.completedAt ?? null,
      nextScheduledAt,
    };
  }),

  /**
   * Update Twitter settings
   */
  updateSettings: protectedProcedure
    .input(updateSettingsInputSchema)
    .mutation(async ({ ctx, input }) => {
      let settings = await ctx.db.twitterSettings.findFirst();

      if (!settings) {
        settings = await ctx.db.twitterSettings.create({
          data: {
            id: 'singleton',
            ...input,
          },
        });
      } else {
        settings = await ctx.db.twitterSettings.update({
          where: { id: settings.id },
          data: input,
        });
      }

      // TODO: Update Temporal Schedule if sync settings changed

      return {
        id: settings.id,
        targetUsername: settings.targetUsername,
        maxFollowings: settings.maxFollowings,
        tweetsPerUser: settings.tweetsPerUser,
        syncEnabled: settings.syncEnabled,
        syncHour: settings.syncHour,
        syncMinute: settings.syncMinute,
        enableTranslation: settings.enableTranslation,
        lastFetchedAt: null,
        nextScheduledAt: null,
      };
    }),

  /**
   * Trigger a new fetch job
   */
  triggerFetch: protectedProcedure.mutation(async ({ ctx }) => {
    // Check if there's already a job in progress
    const runningJob = await ctx.db.twitterFetchJob.findFirst({
      where: { status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
    });

    if (runningJob) {
      return {
        success: false,
        jobId: runningJob.id,
        message: '已有抓取任务正在进行中',
        alreadyRunning: true,
      };
    }

    // Check if settings are configured
    const settings = await ctx.db.twitterSettings.findFirst();
    if (!settings?.targetUsername) {
      return {
        success: false,
        jobId: undefined,
        message: '请先配置目标 Twitter 用户名',
        alreadyRunning: false,
      };
    }

    try {
      // Create job first
      const job = await ctx.db.twitterFetchJob.create({
        data: {
          status: 'IN_PROGRESS',
          triggeredBy: ctx.session.user.id ?? 'anonymous',
          startedAt: new Date(),
        },
      });

      // Start Temporal workflow
      const client = await getTemporalClient();
      const userId = ctx.session.user.id ?? 'anonymous';
      const workflowId = getWorkflowId('twitter-fetch', userId);

      await client.workflow.start('twitterFetchWorkflow', {
        taskQueue: TASK_QUEUES.NODE,
        workflowId,
        args: [{ jobId: job.id, triggeredBy: userId }],
      });

      return {
        success: true,
        jobId: job.id,
        message: '抓取任务已启动',
        alreadyRunning: false,
      };
    } catch (error) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: error instanceof Error ? error.message : '启动抓取任务失败',
      });
    }
  }),

  /**
   * Cancel a running fetch job
   */
  cancelJob: protectedProcedure.mutation(async ({ ctx }) => {
    const runningJob = await ctx.db.twitterFetchJob.findFirst({
      where: { status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
    });

    if (!runningJob) {
      return {
        success: false,
        message: '没有正在进行的任务',
      };
    }

    try {
      const client = await getTemporalClient();

      // Find and terminate workflows
      const workflows = client.workflow.list({
        query: `WorkflowType = 'twitterFetchWorkflow' AND ExecutionStatus = 'Running'`,
      });

      for await (const workflow of workflows) {
        try {
          const handle = client.workflow.getHandle(workflow.workflowId);
          await handle.terminate('User cancelled');
        } catch (e) {
          console.warn(`Failed to terminate workflow ${workflow.workflowId}:`, e);
        }
      }

      // Update job status
      await ctx.db.twitterFetchJob.update({
        where: { id: runningJob.id },
        data: {
          status: 'FAILED',
          completedAt: new Date(),
          errorMessage: '用户手动取消',
        },
      });

      return {
        success: true,
        message: '任务已取消',
      };
    } catch (error) {
      console.error('Failed to cancel job:', error);

      await ctx.db.twitterFetchJob.update({
        where: { id: runningJob.id },
        data: {
          status: 'FAILED',
          completedAt: new Date(),
          errorMessage: '用户手动取消（工作流终止失败）',
        },
      });

      return {
        success: true,
        message: '任务已标记为取消',
      };
    }
  }),

  /**
   * Subscribe to progress events for a job
   */
  subscribeProgress: protectedProcedure
    .input(subscribeProgressInputSchema)
    .subscription(async function* ({ ctx, input, signal }) {
      const { jobId, lastEventId } = input;
      const userId = ctx.session.user.id;

      // Verify user owns this job
      const job = await ctx.db.twitterFetchJob.findUnique({
        where: { id: jobId },
        select: { id: true, triggeredBy: true, status: true },
      });

      if (!job) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: '任务不存在',
        });
      }

      if (job.triggeredBy !== userId) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: '无权查看此任务的进度',
        });
      }

      // If lastEventId is provided, first yield historical events
      if (lastEventId) {
        const lastEvent = await ctx.db.twitterProgressEvent.findUnique({
          where: { id: lastEventId },
          select: { createdAt: true },
        });

        if (lastEvent) {
          const historicalEvents = await ctx.db.twitterProgressEvent.findMany({
            where: {
              jobId,
              createdAt: { gt: lastEvent.createdAt },
            },
            orderBy: { createdAt: 'asc' },
          });

          for (const event of historicalEvents) {
            const progressEvent: TwitterProgressEvent = {
              id: event.id,
              jobId: event.jobId,
              type: event.type,
              step: {
                name: event.stepName,
                current: event.stepCurrent,
                total: event.stepTotal,
                status: event.stepStatus as TwitterProgressEvent['step']['status'],
              },
              message: event.message,
              detail: event.detail as TwitterProgressEvent['detail'],
              timestamp: event.createdAt,
            };
            yield tracked(event.id, progressEvent);
          }
        }
      }

      // Subscribe to real-time events via Redis Pub/Sub
      const abortController = new AbortController();

      if (signal) {
        signal.addEventListener('abort', () => abortController.abort());
      }

      try {
        const channel = getTwitterProgressChannel(jobId);

        if (await isRedisHealthy()) {
          for await (const event of subscribeToTwitterChannel(channel, abortController.signal)) {
            yield tracked(event.id, event);
          }
        } else {
          // Fallback to database polling
          let lastCreatedAt: Date | null = null;
          let isComplete = false;

          while (!isComplete && !abortController.signal.aborted) {
            const whereClause: { jobId: string; createdAt?: { gt: Date } } = { jobId };
            if (lastCreatedAt) {
              whereClause.createdAt = { gt: lastCreatedAt };
            }

            const dbEvents = await ctx.db.twitterProgressEvent.findMany({
              where: whereClause,
              orderBy: { createdAt: 'asc' },
              take: 100,
            });

            for (const event of dbEvents) {
              lastCreatedAt = event.createdAt;

              const progressEvent: TwitterProgressEvent = {
                id: event.id,
                jobId: event.jobId,
                type: event.type as TwitterProgressEvent['type'],
                step: {
                  name: event.stepName,
                  current: event.stepCurrent,
                  total: event.stepTotal,
                  status: event.stepStatus as TwitterProgressEvent['step']['status'],
                },
                message: event.message,
                detail: event.detail as TwitterProgressEvent['detail'],
                timestamp: event.createdAt,
              };

              yield tracked(event.id, progressEvent);

              if (event.type === 'COMPLETED' || event.type === 'FAILED') {
                isComplete = true;
                break;
              }
            }

            if (!isComplete && !abortController.signal.aborted) {
              await new Promise((resolve) => setTimeout(resolve, 1000));
            }
          }
        }
      } catch (error) {
        if (!abortController.signal.aborted) {
          console.error('[subscribeProgress] Error:', error);
        }
      }
    }),

  /**
   * Get progress history for a job
   */
  getProgressHistory: protectedProcedure
    .input(getProgressHistoryInputSchema)
    .query(async ({ ctx, input }) => {
      const { jobId } = input;
      const userId = ctx.session.user.id;

      // Verify user owns this job
      const job = await ctx.db.twitterFetchJob.findUnique({
        where: { id: jobId },
        select: {
          id: true,
          triggeredBy: true,
          status: true,
          startedAt: true,
          completedAt: true,
        },
      });

      if (!job) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: '任务不存在',
        });
      }

      if (job.triggeredBy !== userId) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: '无权查看此任务的进度',
        });
      }

      const events = await ctx.db.twitterProgressEvent.findMany({
        where: { jobId },
        orderBy: { createdAt: 'asc' },
      });

      return {
        events: events.map((event) => ({
          id: event.id,
          jobId: event.jobId,
          userId: event.userId,
          type: event.type,
          step: {
            name: event.stepName,
            current: event.stepCurrent,
            total: event.stepTotal,
            status: event.stepStatus.toLowerCase() as
              | 'pending'
              | 'in_progress'
              | 'completed'
              | 'failed',
          },
          message: event.message,
          detail: event.detail as Record<string, unknown> | undefined,
          timestamp: event.createdAt,
        })),
        job: {
          id: job.id,
          status: job.status,
          startedAt: job.startedAt,
          completedAt: job.completedAt,
        },
      };
    }),

  /**
   * Get active job for current user
   */
  getActiveJob: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;

    const activeJob = await ctx.db.twitterFetchJob.findFirst({
      where: {
        triggeredBy: userId,
        status: 'IN_PROGRESS',
      },
      orderBy: { startedAt: 'desc' },
      select: {
        id: true,
        status: true,
        startedAt: true,
      },
    });

    return {
      hasActiveJob: activeJob !== null,
      job: activeJob,
    };
  }),

  /**
   * Get followed users list
   */
  getUsers: protectedProcedure.query(async ({ ctx }) => {
    const users = await ctx.db.twitterUser.findMany({
      orderBy: { fetchedAt: 'desc' },
      take: 100,
      select: {
        id: true,
        twitterId: true,
        username: true,
        displayName: true,
        profileImageUrl: true,
        description: true,
        followersCount: true,
        followingCount: true,
        fetchedAt: true,
        _count: {
          select: { tweets: true },
        },
      },
    });

    return users.map((user) => ({
      ...user,
      tweetsCount: user._count.tweets,
    }));
  }),
});
