/**
 * GitHub Trending Router
 * Feature: 007-github-trending
 *
 * Provides tRPC endpoints for browsing and managing GitHub Trending data
 */

import { createId } from '@paralleldrive/cuid2';
import { TRPCError, tracked } from '@trpc/server';
import { getRedisPublisher, getRedisSubscriber } from '~/lib/progress-pubsub';
import {
  getTrendingProgressHistoryInputSchema,
  listTrendingDevelopersInputSchema,
  listTrendingReposInputSchema,
  subscribeTrendingProgressInputSchema,
  triggerTrendingFetchInputSchema,
} from '~/server/api/schemas/trending';
import { createTRPCRouter, protectedProcedure } from '~/server/api/trpc';
import { getTemporalClient, getWorkflowId, TASK_QUEUES } from '~/server/temporal-client';
import type { TrendingProgressEvent as TrendingProgressEventInterface } from '~/temporal/interfaces/trending';
import { getTrendingProgressChannel } from '~/workers/node/activities/trending';

export const trendingRouter = createTRPCRouter({
  /**
   * List trending repositories with pagination and filters
   */
  listRepos: protectedProcedure
    .input(listTrendingReposInputSchema)
    .query(async ({ ctx, input }) => {
      const { dateRange, language, cursor, pageSize } = input;

      // Get the latest job for this date range
      const latestJob = await ctx.db.trendingFetchJob.findFirst({
        where: {
          status: 'COMPLETED',
          dateRange,
        },
        orderBy: { completedAt: 'desc' },
        select: { id: true },
      });

      // Build where clause
      const where: {
        dateRange: typeof dateRange;
        fetchJobId?: string;
        language?: string;
      } = {
        dateRange,
      };

      if (latestJob) {
        where.fetchJobId = latestJob.id;
      }

      if (language) {
        where.language = language;
      }

      const items = await ctx.db.trendingRepo.findMany({
        where,
        take: pageSize + 1,
        cursor: cursor ? { id: cursor } : undefined,
        orderBy: { rank: 'asc' },
        select: {
          id: true,
          repoFullName: true,
          repoUrl: true,
          description: true,
          descriptionCn: true,
          language: true,
          languageColor: true,
          languages: true,
          stars: true,
          forks: true,
          starsToday: true,
          builtBy: true,
          dateRange: true,
          rank: true,
          fetchedAt: true,
        },
      });

      // Determine next cursor
      let nextCursor: string | undefined;
      if (items.length > pageSize) {
        const nextItem = items.pop();
        nextCursor = nextItem?.id;
      }

      // Get total count
      const total = await ctx.db.trendingRepo.count({ where });

      return {
        items: items.map((item) => ({
          ...item,
          builtBy: (item.builtBy as TrendingProgressEventInterface['detail'][]) ?? [],
          languages: item.languages as Array<{
            name: string;
            percentage: number;
            color: string;
            bytes: number;
          }> | null,
        })),
        nextCursor,
        total,
      };
    }),

  /**
   * List trending developers with pagination
   */
  listDevelopers: protectedProcedure
    .input(listTrendingDevelopersInputSchema)
    .query(async ({ ctx, input }) => {
      const { dateRange, cursor, pageSize } = input;

      // Get the latest job for this date range
      const latestJob = await ctx.db.trendingFetchJob.findFirst({
        where: {
          status: 'COMPLETED',
          dateRange,
        },
        orderBy: { completedAt: 'desc' },
        select: { id: true },
      });

      const where: {
        dateRange: typeof dateRange;
        fetchJobId?: string;
      } = {
        dateRange,
      };

      if (latestJob) {
        where.fetchJobId = latestJob.id;
      }

      const items = await ctx.db.trendingDeveloper.findMany({
        where,
        take: pageSize + 1,
        cursor: cursor ? { id: cursor } : undefined,
        orderBy: { rank: 'asc' },
        select: {
          id: true,
          username: true,
          profileUrl: true,
          avatarUrl: true,
          name: true,
          introCn: true,
          sponsorable: true,
          popularRepo: true,
          popularRepoUrl: true,
          popularRepoDesc: true,
          dateRange: true,
          rank: true,
          fetchedAt: true,
        },
      });

      // Determine next cursor
      let nextCursor: string | undefined;
      if (items.length > pageSize) {
        const nextItem = items.pop();
        nextCursor = nextItem?.id;
      }

      // Get total count
      const total = await ctx.db.trendingDeveloper.count({ where });

      return {
        items,
        nextCursor,
        total,
      };
    }),

  /**
   * Get latest fetch job status
   */
  getLatestJob: protectedProcedure.query(async ({ ctx }) => {
    const job = await ctx.db.trendingFetchJob.findFirst({
      orderBy: { startedAt: 'desc' },
    });

    if (!job) {
      return null;
    }

    return {
      id: job.id,
      status: job.status,
      dateRange: job.dateRange,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      repoCount: job.repoCount,
      devCount: job.devCount,
      errorMessage: job.errorMessage,
      triggeredBy: job.triggeredBy,
    };
  }),

  /**
   * Get active job for current user
   */
  getActiveJob: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;

    const activeJob = await ctx.db.trendingFetchJob.findFirst({
      where: {
        triggeredBy: userId,
        status: 'IN_PROGRESS',
      },
      orderBy: { startedAt: 'desc' },
      select: {
        id: true,
        status: true,
        dateRange: true,
        startedAt: true,
      },
    });

    return {
      hasActiveJob: activeJob !== null,
      job: activeJob,
    };
  }),

  /**
   * Get trending statistics
   */
  stats: protectedProcedure.query(async ({ ctx }) => {
    const [totalRepos, totalDevelopers, totalJobs, latestJob, topLanguages] = await Promise.all([
      ctx.db.trendingRepo.count(),
      ctx.db.trendingDeveloper.count(),
      ctx.db.trendingFetchJob.count(),
      ctx.db.trendingFetchJob.findFirst({
        where: { status: 'COMPLETED' },
        orderBy: { completedAt: 'desc' },
      }),
      ctx.db.trendingRepo.groupBy({
        by: ['language'],
        _count: { language: true },
        where: { language: { not: null } },
        orderBy: { _count: { language: 'desc' } },
        take: 10,
      }),
    ]);

    return {
      totalRepos,
      totalDevelopers,
      totalJobs,
      lastFetchedAt: latestJob?.completedAt ?? null,
      topLanguages: topLanguages.map((l) => ({
        language: l.language ?? 'Unknown',
        count: l._count.language,
      })),
    };
  }),

  /**
   * Trigger a new fetch job
   */
  triggerFetch: protectedProcedure
    .input(triggerTrendingFetchInputSchema)
    .mutation(async ({ ctx, input }) => {
      const { dateRange, languages, spokenLanguage, programmingLanguage } = input;

      // Check if there's already a job in progress
      const runningJob = await ctx.db.trendingFetchJob.findFirst({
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
        const workflowId = getWorkflowId('trending-fetch', userId);

        await client.workflow.start('trendingFetchWorkflow', {
          taskQueue: TASK_QUEUES.NODE,
          workflowId,
          args: [
            {
              dateRange,
              languages,
              spokenLanguage,
              programmingLanguage,
              triggeredBy: userId,
            },
          ],
        });

        // Wait briefly for the job to be created in the database
        await new Promise((resolve) => setTimeout(resolve, 500));

        // Get the actual database job ID
        const newJob = await ctx.db.trendingFetchJob.findFirst({
          where: {
            triggeredBy: userId,
            status: 'IN_PROGRESS',
          },
          orderBy: { startedAt: 'desc' },
        });

        return {
          success: true,
          jobId: newJob?.id ?? undefined,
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
    const userId = ctx.session.user.id ?? 'anonymous';

    // Find the running job
    const runningJob = await ctx.db.trendingFetchJob.findFirst({
      where: { status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
    });

    if (!runningJob) {
      return {
        success: false,
        message: '没有正在进行的任务',
      };
    }

    // Publish CANCELLED progress event
    const publishCancelledEvent = async () => {
      const eventId = createId();
      const timestamp = new Date();
      const cancelledEvent: TrendingProgressEventInterface = {
        id: eventId,
        jobId: runningJob.id,
        userId,
        type: 'CANCELLED',
        step: {
          name: '任务取消',
          current: 0,
          total: 5,
          status: 'FAILED',
        },
        message: '用户手动取消任务',
        timestamp,
      };

      // Publish to Redis
      try {
        const channel = getTrendingProgressChannel(runningJob.id);
        const pub = getRedisPublisher();
        await pub.publish(channel, JSON.stringify(cancelledEvent));
      } catch (e) {
        console.warn('Failed to publish CANCELLED event to Redis:', e);
      }

      // Persist to database
      await ctx.db.trendingProgressEvent.create({
        data: {
          id: eventId,
          jobId: runningJob.id,
          userId,
          type: 'CANCELLED',
          stepName: '任务取消',
          stepCurrent: 0,
          stepTotal: 5,
          stepStatus: 'FAILED',
          message: '用户手动取消任务',
          createdAt: timestamp,
        },
      });
    };

    try {
      // Try to signal the Temporal workflow for graceful cancellation (T021)
      const client = await getTemporalClient();

      // Find running workflows matching the job
      const workflows = client.workflow.list({
        query: `WorkflowType = 'trendingFetchWorkflow' AND ExecutionStatus = 'Running'`,
      });

      for await (const workflow of workflows) {
        try {
          const handle = client.workflow.getHandle(workflow.workflowId);
          // First try to send cancel signal for graceful cancellation
          await handle.signal('cancelTrending');
          console.log(`Sent cancel signal to workflow ${workflow.workflowId}`);

          // Wait a short time for graceful cancellation
          await new Promise((resolve) => setTimeout(resolve, 2000));

          // Check if workflow is still running
          const description = await handle.describe();
          if (description.status.name === 'RUNNING') {
            // Force terminate if signal didn't work
            console.log(`Workflow ${workflow.workflowId} still running, force terminating`);
            await handle.terminate('User cancelled (signal timeout)');
          }
        } catch (e) {
          console.warn(`Failed to cancel workflow ${workflow.workflowId}:`, e);
          // Try force termination as fallback
          try {
            const handle = client.workflow.getHandle(workflow.workflowId);
            await handle.terminate('User cancelled');
          } catch (terminateError) {
            console.warn(`Failed to terminate workflow ${workflow.workflowId}:`, terminateError);
          }
        }
      }

      // Publish CANCELLED event before updating job status
      await publishCancelledEvent();

      // Update job status
      await ctx.db.trendingFetchJob.update({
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

      await ctx.db.trendingFetchJob.update({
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

  // ============================================
  // Progress Subscription Endpoints
  // ============================================

  /**
   * Subscribe to progress events for a job
   */
  subscribeProgress: protectedProcedure
    .input(subscribeTrendingProgressInputSchema)
    .subscription(async function* ({ ctx, input, signal }) {
      const { jobId, lastEventId } = input;
      const userId = ctx.session.user.id;

      // Verify user owns this job (user isolation)
      const job = await ctx.db.trendingFetchJob.findUnique({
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
        const lastEvent = await ctx.db.trendingProgressEvent.findUnique({
          where: { id: lastEventId },
          select: { createdAt: true },
        });

        if (lastEvent) {
          const historicalEvents = await ctx.db.trendingProgressEvent.findMany({
            where: {
              jobId,
              createdAt: { gt: lastEvent.createdAt },
            },
            orderBy: { createdAt: 'asc' },
          });

          for (const event of historicalEvents) {
            const progressEvent: TrendingProgressEventInterface = {
              id: event.id,
              jobId: event.jobId,
              userId: event.userId,
              type: event.type as TrendingProgressEventInterface['type'],
              step: {
                name: event.stepName ?? '',
                current: event.stepCurrent ?? 0,
                total: event.stepTotal ?? 5,
                status: event.stepStatus as TrendingProgressEventInterface['step']['status'],
              },
              message: event.message,
              detail: event.detail as TrendingProgressEventInterface['detail'],
              timestamp: event.createdAt,
            };
            yield tracked(event.id, progressEvent);
          }
        }
      }

      // Subscribe to real-time events via Redis Pub/Sub
      const channel = getTrendingProgressChannel(jobId);
      const subscriber = getRedisSubscriber();
      const messageQueue: TrendingProgressEventInterface[] = [];
      let resolver: (() => void) | null = null;
      let isComplete = false;

      const messageHandler = (ch: string, message: string) => {
        if (ch === channel) {
          try {
            const event = JSON.parse(message) as TrendingProgressEventInterface;
            if (typeof event.timestamp === 'string') {
              event.timestamp = new Date(event.timestamp);
            }
            messageQueue.push(event);
            if (resolver) {
              resolver();
              resolver = null;
            }
          } catch (error) {
            console.error('[Trending Progress] Failed to parse message:', error);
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

        if (signal) {
          signal.addEventListener('abort', abortHandler);
        }

        while (!isComplete && !signal?.aborted) {
          if (messageQueue.length > 0) {
            const event = messageQueue.shift()!;
            yield tracked(event.id, event);

            // Check if this is a terminal event
            if (
              event.type === 'COMPLETED' ||
              event.type === 'FAILED' ||
              event.type === 'CANCELLED'
            ) {
              break;
            }
          } else {
            // Wait for next message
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
        if (signal) {
          signal.removeEventListener('abort', abortHandler);
        }
        subscriber.off('message', messageHandler);
        await subscriber.unsubscribe(channel);
        await subscriber.quit();
      }
    }),

  /**
   * Get progress history for a job
   */
  getProgressHistory: protectedProcedure
    .input(getTrendingProgressHistoryInputSchema)
    .query(async ({ ctx, input }) => {
      const { jobId } = input;
      const userId = ctx.session.user.id;

      // Verify user owns this job
      const job = await ctx.db.trendingFetchJob.findUnique({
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

      const events = await ctx.db.trendingProgressEvent.findMany({
        where: { jobId },
        orderBy: { createdAt: 'asc' },
      });

      return {
        events: events.map((event) => ({
          id: event.id,
          jobId: event.jobId,
          userId: event.userId,
          type: event.type as TrendingProgressEventInterface['type'],
          step: {
            name: event.stepName ?? '',
            current: event.stepCurrent ?? 0,
            total: event.stepTotal ?? 5,
            status: event.stepStatus as TrendingProgressEventInterface['step']['status'],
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
});
