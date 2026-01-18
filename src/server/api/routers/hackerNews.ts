/**
 * Hacker News Router
 * Feature: 005-hackernews-aggregator
 * Feature: 006-realtime-progress-stream
 *
 * Provides tRPC endpoints for browsing and managing HN news
 */

import { createId } from '@paralleldrive/cuid2';
import { TRPCError, tracked } from '@trpc/server';
import {
  getProgressChannel,
  publishToChannel,
  subscribeProgress as subscribeProgressFromPubSub,
} from '~/lib/progress-pubsub';
import {
  getNewsDetailInputSchema,
  getProgressHistoryInputSchema,
  listNewsInputSchema,
  searchNewsInputSchema,
  subscribeProgressInputSchema,
  updateSettingsInputSchema,
} from '~/server/api/schemas/hackerNews';
import { adminProcedure, createTRPCRouter, protectedProcedure } from '~/server/api/trpc';
import { getTemporalClient, getWorkflowId, TASK_QUEUES } from '~/server/temporal-client';
import type { HNProgressEvent } from '~/temporal/interfaces/hackerNews';
import { SCHEDULE_IDS } from '~/temporal/schedules';

type HNFetchFrequencyType = 'DAILY' | 'EVERY_4H' | 'EVERY_8H';

/**
 * Get cron expression for fetch frequency
 */
function getCronExpression(frequency: HNFetchFrequencyType): string {
  switch (frequency) {
    case 'DAILY':
      return '0 2 * * *'; // 02:00 UTC daily
    case 'EVERY_4H':
      return '0 */4 * * *'; // Every 4 hours
    case 'EVERY_8H':
      return '0 */8 * * *'; // Every 8 hours
    default:
      return '0 2 * * *';
  }
}

export const hackerNewsRouter = createTRPCRouter({
  /**
   * R10: List news with cursor-based pagination
   * Supports sorting by hotRank, fetchedAt, or hnScore
   */
  list: protectedProcedure.input(listNewsInputSchema).query(async ({ ctx, input }) => {
    const { cursor, pageSize, sortBy, sortOrder } = input;

    // Build order by clause
    const orderBy: Record<string, 'asc' | 'desc'> = {
      [sortBy]: sortOrder,
    };

    // For hotRank sorting, use ascending order for rank (lower = better)
    if (sortBy === 'hotRank') {
      orderBy.hotRank = sortOrder === 'desc' ? 'asc' : 'desc';
    }

    const items = await ctx.db.hackerNewsItem.findMany({
      take: pageSize + 1,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy,
      select: {
        id: true,
        hnStoryId: true,
        title: true,
        url: true,
        summary: true,
        hnScore: true,
        commentCount: true,
        author: true,
        hnPublishedAt: true,
        fetchedAt: true,
        hotRank: true,
        contentAvailable: true,
      },
    });

    // Determine next cursor
    let nextCursor: string | undefined;
    if (items.length > pageSize) {
      const nextItem = items.pop();
      nextCursor = nextItem?.id;
    }

    // Get total count
    const total = await ctx.db.hackerNewsItem.count();

    return {
      items,
      nextCursor,
      total,
    };
  }),

  /**
   * Search news with keyword and date filters
   */
  search: protectedProcedure.input(searchNewsInputSchema).query(async ({ ctx, input }) => {
    const { keyword, startDate, endDate, page, pageSize } = input;

    // Build where clause
    const where: {
      OR?: Array<{
        title?: { contains: string; mode: 'insensitive' };
        summary?: { contains: string; mode: 'insensitive' };
      }>;
      hnPublishedAt?: { gte?: Date; lte?: Date };
    } = {};

    if (keyword) {
      where.OR = [
        { title: { contains: keyword, mode: 'insensitive' } },
        { summary: { contains: keyword, mode: 'insensitive' } },
      ];
    }

    if (startDate || endDate) {
      where.hnPublishedAt = {};
      if (startDate) {
        where.hnPublishedAt.gte = new Date(startDate);
      }
      if (endDate) {
        where.hnPublishedAt.lte = new Date(endDate);
      }
    }

    const skip = (page - 1) * pageSize;

    const [items, total] = await Promise.all([
      ctx.db.hackerNewsItem.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { hotRank: 'asc' },
        select: {
          id: true,
          hnStoryId: true,
          title: true,
          url: true,
          summary: true,
          hnScore: true,
          commentCount: true,
          author: true,
          hnPublishedAt: true,
          fetchedAt: true,
          hotRank: true,
          contentAvailable: true,
        },
      }),
      ctx.db.hackerNewsItem.count({ where }),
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
   * Get news detail by ID
   */
  getDetail: protectedProcedure.input(getNewsDetailInputSchema).query(async ({ ctx, input }) => {
    const item = await ctx.db.hackerNewsItem.findUnique({
      where: { id: input.id },
    });

    if (!item) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'News item not found',
      });
    }

    return {
      id: item.id,
      hnStoryId: item.hnStoryId,
      title: item.title,
      url: item.url,
      content: item.content,
      summary: item.summary,
      hnScore: item.hnScore,
      commentCount: item.commentCount,
      author: item.author,
      hnPublishedAt: item.hnPublishedAt,
      fetchedAt: item.fetchedAt,
      hotRank: item.hotRank,
      contentAvailable: item.contentAvailable,
    };
  }),

  /**
   * Get latest fetch job status
   */
  getLatestJob: protectedProcedure.query(async ({ ctx }) => {
    const job = await ctx.db.hNFetchJob.findFirst({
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
      itemCount: job.itemCount,
      errorMessage: job.errorMessage,
    };
  }),

  /**
   * Get news statistics
   */
  stats: protectedProcedure.query(async ({ ctx }) => {
    const [total, todayCount, latestJob] = await Promise.all([
      ctx.db.hackerNewsItem.count(),
      ctx.db.hackerNewsItem.count({
        where: {
          fetchedAt: {
            gte: new Date(new Date().setHours(0, 0, 0, 0)),
          },
        },
      }),
      ctx.db.hNFetchJob.findFirst({
        where: { status: 'COMPLETED' },
        orderBy: { completedAt: 'desc' },
      }),
    ]);

    return {
      total,
      todayCount,
      lastFetchedAt: latestJob?.completedAt ?? null,
    };
  }),

  /**
   * R16: Get HN settings (admin only)
   */
  getSettings: adminProcedure.query(async ({ ctx }) => {
    // Get or create settings
    let settings = await ctx.db.hNGlobalSettings.findFirst();

    if (!settings) {
      settings = await ctx.db.hNGlobalSettings.create({
        data: {
          fetchFrequency: 'DAILY',
        },
      });
    }

    // Get last completed job time
    const lastJob = await ctx.db.hNFetchJob.findFirst({
      where: { status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
    });

    // Calculate next scheduled time based on frequency
    const now = new Date();
    let nextScheduledAt: Date | null = null;
    if (settings.fetchFrequency === 'DAILY') {
      nextScheduledAt = new Date(now);
      nextScheduledAt.setUTCHours(2, 0, 0, 0);
      if (nextScheduledAt <= now) {
        nextScheduledAt.setDate(nextScheduledAt.getDate() + 1);
      }
    } else if (settings.fetchFrequency === 'EVERY_4H') {
      const hours = Math.ceil(now.getUTCHours() / 4) * 4;
      nextScheduledAt = new Date(now);
      nextScheduledAt.setUTCHours(hours % 24, 0, 0, 0);
      if (nextScheduledAt <= now) {
        nextScheduledAt.setTime(nextScheduledAt.getTime() + 4 * 60 * 60 * 1000);
      }
    } else if (settings.fetchFrequency === 'EVERY_8H') {
      const hours = Math.ceil(now.getUTCHours() / 8) * 8;
      nextScheduledAt = new Date(now);
      nextScheduledAt.setUTCHours(hours % 24, 0, 0, 0);
      if (nextScheduledAt <= now) {
        nextScheduledAt.setTime(nextScheduledAt.getTime() + 8 * 60 * 60 * 1000);
      }
    }

    return {
      fetchFrequency: settings.fetchFrequency,
      lastFetchedAt: lastJob?.completedAt ?? null,
      nextScheduledAt,
    };
  }),

  /**
   * R16: Update HN settings (admin only)
   */
  updateSettings: adminProcedure
    .input(updateSettingsInputSchema)
    .mutation(async ({ ctx, input }) => {
      const { fetchFrequency } = input;

      // Update database settings
      let settings = await ctx.db.hNGlobalSettings.findFirst();

      if (!settings) {
        settings = await ctx.db.hNGlobalSettings.create({
          data: { fetchFrequency },
        });
      } else {
        settings = await ctx.db.hNGlobalSettings.update({
          where: { id: settings.id },
          data: { fetchFrequency },
        });
      }

      // Update Temporal Schedule cron expression
      try {
        const client = await getTemporalClient();
        const handle = client.schedule.getHandle(SCHEDULE_IDS.HN_FETCH);

        const cronExpression = getCronExpression(fetchFrequency);
        await handle.update((prev) => ({
          ...prev,
          spec: {
            ...prev.spec,
            cronExpressions: [cronExpression],
          },
        }));
      } catch (error) {
        console.error('Failed to update Temporal schedule:', error);
        // Don't throw - the database update succeeded
      }

      return {
        fetchFrequency: settings.fetchFrequency,
        lastFetchedAt: null,
        nextScheduledAt: null,
      };
    }),

  /**
   * Cancel a running fetch job
   * Terminates the Temporal workflow and marks job as CANCELLED
   * T048: Publishes CANCELLED progress event
   */
  cancelJob: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user.id ?? 'anonymous';

    // Find the running job
    const runningJob = await ctx.db.hNFetchJob.findFirst({
      where: { status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
    });

    if (!runningJob) {
      return {
        success: false,
        message: '没有正在进行的任务',
      };
    }

    // T048: Publish CANCELLED progress event
    const publishCancelledEvent = async () => {
      const eventId = createId();
      const timestamp = new Date();
      const cancelledEvent: HNProgressEvent = {
        id: eventId,
        jobId: runningJob.id,
        userId,
        type: 'CANCELLED',
        step: {
          name: '任务取消',
          current: 0,
          total: 7,
          status: 'failed',
        },
        message: '用户手动取消任务',
        timestamp,
      };

      // Publish to Redis
      const channel = getProgressChannel(runningJob.id);
      await publishToChannel(channel, cancelledEvent);

      // Persist to database
      await ctx.db.hNProgressEvent.create({
        data: {
          id: eventId,
          jobId: runningJob.id,
          userId,
          type: 'CANCELLED',
          stepName: '任务取消',
          stepCurrent: 0,
          stepTotal: 7,
          stepStatus: 'FAILED',
          message: '用户手动取消任务',
          createdAt: timestamp,
        },
      });
    };

    try {
      // Try to terminate the Temporal workflow
      const client = await getTemporalClient();

      // Find and terminate workflows matching the job
      const workflows = client.workflow.list({
        query: `WorkflowType = 'hnFetchWorkflow' AND ExecutionStatus = 'Running'`,
      });

      for await (const workflow of workflows) {
        try {
          const handle = client.workflow.getHandle(workflow.workflowId);
          await handle.terminate('User cancelled');
        } catch (e) {
          console.warn(`Failed to terminate workflow ${workflow.workflowId}:`, e);
        }
      }

      // Publish CANCELLED event before updating job status
      await publishCancelledEvent();

      // Update job status
      await ctx.db.hNFetchJob.update({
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

      // Still try to publish CANCELLED event and update the database
      try {
        await publishCancelledEvent();
      } catch (e) {
        console.warn('Failed to publish CANCELLED event:', e);
      }

      await ctx.db.hNFetchJob.update({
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
   * R13: Trigger a new fetch job
   * Starts the hnFetchWorkflow via Temporal
   * Modified for 006-realtime-progress-stream: Returns database job ID
   */
  triggerFetch: protectedProcedure.mutation(async ({ ctx }) => {
    // Check if there's already a job in progress
    const runningJob = await ctx.db.hNFetchJob.findFirst({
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

    try {
      // Start Temporal workflow
      const client = await getTemporalClient();
      const userId = ctx.session.user.id ?? 'anonymous';
      const workflowId = getWorkflowId('hn-fetch', userId);

      await client.workflow.start('hnFetchWorkflow', {
        taskQueue: TASK_QUEUES.NODE,
        workflowId,
        args: [{ triggeredBy: userId, userId }],
      });

      // Wait briefly for the job to be created in the database
      // The workflow's first activity (startFetchJob) creates the database record
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Get the actual database job ID
      const newJob = await ctx.db.hNFetchJob.findFirst({
        where: {
          triggeredBy: userId,
          status: 'IN_PROGRESS',
        },
        orderBy: { startedAt: 'desc' },
      });

      return {
        success: true,
        jobId: newJob?.id ?? undefined, // Return database job ID for progress subscription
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

  // ============================================
  // Progress Subscription Endpoints (006-realtime-progress-stream)
  // ============================================

  /**
   * T024-T026: Subscribe to progress events for a job
   * Uses SSE via tRPC subscription
   */
  subscribeProgress: protectedProcedure
    .input(subscribeProgressInputSchema)
    .subscription(async function* ({ ctx, input, signal }) {
      const { jobId, lastEventId } = input;
      const userId = ctx.session.user.id;

      // T025: Verify user owns this job (user isolation)
      const job = await ctx.db.hNFetchJob.findUnique({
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
        const lastEvent = await ctx.db.hNProgressEvent.findUnique({
          where: { id: lastEventId },
          select: { createdAt: true },
        });

        if (lastEvent) {
          const historicalEvents = await ctx.db.hNProgressEvent.findMany({
            where: {
              jobId,
              createdAt: { gt: lastEvent.createdAt },
            },
            orderBy: { createdAt: 'asc' },
          });

          for (const event of historicalEvents) {
            const progressEvent: HNProgressEvent = {
              id: event.id,
              jobId: event.jobId,
              userId: event.userId,
              type: event.type,
              step: {
                name: event.stepName,
                current: event.stepCurrent,
                total: event.stepTotal,
                status: event.stepStatus.toLowerCase() as HNProgressEvent['step']['status'],
              },
              message: event.message,
              detail: event.detail as HNProgressEvent['detail'],
              timestamp: event.createdAt,
            };
            // T026: Use tracked() helper for automatic reconnection support
            yield tracked(event.id, progressEvent);
          }
        }
      }

      // Subscribe to real-time events via Redis Pub/Sub
      const abortController = new AbortController();

      // Link the tRPC signal to our abort controller
      if (signal) {
        signal.addEventListener('abort', () => abortController.abort());
      }

      try {
        for await (const event of subscribeProgressFromPubSub(jobId, abortController.signal)) {
          // T026: Use tracked() helper for automatic reconnection support
          yield tracked(event.id, event);
        }
      } catch (error) {
        // Only log if not aborted
        if (!abortController.signal.aborted) {
          console.error('[subscribeProgress] Error:', error);
        }
      }
    }),

  /**
   * Get progress history for a job (T038 - Phase 5)
   */
  getProgressHistory: protectedProcedure
    .input(getProgressHistoryInputSchema)
    .query(async ({ ctx, input }) => {
      const { jobId } = input;
      const userId = ctx.session.user.id;

      // Verify user owns this job
      const job = await ctx.db.hNFetchJob.findUnique({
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

      const events = await ctx.db.hNProgressEvent.findMany({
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
   * Get active job for current user (T039 - Phase 5)
   */
  getActiveJob: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;

    const activeJob = await ctx.db.hNFetchJob.findFirst({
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
});
