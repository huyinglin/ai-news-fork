/**
 * arXiv Router
 * Feature: arXiv Weekly Hot Papers
 *
 * Provides tRPC endpoints for browsing and managing arXiv papers
 */

import { createId } from '@paralleldrive/cuid2';
import { TRPCError, tracked } from '@trpc/server';
import {
  getArxivProgressChannel,
  publishArxivToChannel,
  subscribeArxivProgress as subscribeArxivProgressFromPubSub,
} from '~/lib/progress-pubsub';
import {
  getPaperDetailInputSchema,
  getProgressHistoryInputSchema,
  listPapersInputSchema,
  searchPapersInputSchema,
  subscribeProgressInputSchema,
  updateSettingsInputSchema,
} from '~/server/api/schemas/arxiv';
import { adminProcedure, createTRPCRouter, protectedProcedure } from '~/server/api/trpc';
import { getTemporalClient, getWorkflowId, TASK_QUEUES } from '~/server/temporal-client';
import type { ArxivProgressEvent } from '~/temporal/interfaces/arxiv';

export const arxivRouter = createTRPCRouter({
  /**
   * List papers with cursor-based pagination
   * Supports sorting by hotRank, fetchedAt, or publishedAt
   */
  list: protectedProcedure.input(listPapersInputSchema).query(async ({ ctx, input }) => {
    const { cursor, pageSize, sortBy, sortOrder } = input;

    // Build order by clause
    const orderBy: Record<string, 'asc' | 'desc'> = {
      [sortBy]: sortOrder,
    };

    // For hotRank sorting, use ascending order for rank (lower = better)
    if (sortBy === 'hotRank') {
      orderBy.hotRank = sortOrder === 'desc' ? 'asc' : 'desc';
    }

    const items = await ctx.db.arxivPaper.findMany({
      take: pageSize + 1,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy,
      select: {
        id: true,
        arxivId: true,
        title: true,
        titleCn: true,
        authors: true,
        abstractCn: true,
        conclusions: true,
        categories: true,
        pdfUrl: true,
        arxivUrl: true,
        publishedAt: true,
        fetchedAt: true,
        hotRank: true,
      },
    });

    // Determine next cursor
    let nextCursor: string | undefined;
    if (items.length > pageSize) {
      const nextItem = items.pop();
      nextCursor = nextItem?.id;
    }

    // Get total count
    const total = await ctx.db.arxivPaper.count();

    return {
      items,
      nextCursor,
      total,
    };
  }),

  /**
   * Search papers with keyword and date filters
   */
  search: protectedProcedure.input(searchPapersInputSchema).query(async ({ ctx, input }) => {
    const { keyword, category, startDate, endDate, page, pageSize } = input;

    // Build where clause
    const where: {
      OR?: Array<{
        title?: { contains: string; mode: 'insensitive' };
        titleCn?: { contains: string; mode: 'insensitive' };
        abstractCn?: { contains: string; mode: 'insensitive' };
      }>;
      categories?: { has: string };
      publishedAt?: { gte?: Date; lte?: Date };
    } = {};

    if (keyword) {
      where.OR = [
        { title: { contains: keyword, mode: 'insensitive' } },
        { titleCn: { contains: keyword, mode: 'insensitive' } },
        { abstractCn: { contains: keyword, mode: 'insensitive' } },
      ];
    }

    if (category) {
      where.categories = { has: category };
    }

    if (startDate || endDate) {
      where.publishedAt = {};
      if (startDate) {
        where.publishedAt.gte = new Date(startDate);
      }
      if (endDate) {
        where.publishedAt.lte = new Date(endDate);
      }
    }

    const skip = (page - 1) * pageSize;

    const [items, total] = await Promise.all([
      ctx.db.arxivPaper.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { hotRank: 'asc' },
        select: {
          id: true,
          arxivId: true,
          title: true,
          titleCn: true,
          authors: true,
          abstractCn: true,
          conclusions: true,
          categories: true,
          pdfUrl: true,
          arxivUrl: true,
          publishedAt: true,
          fetchedAt: true,
          hotRank: true,
        },
      }),
      ctx.db.arxivPaper.count({ where }),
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
   * Get paper detail by ID
   */
  getDetail: protectedProcedure.input(getPaperDetailInputSchema).query(async ({ ctx, input }) => {
    const item = await ctx.db.arxivPaper.findUnique({
      where: { id: input.id },
    });

    if (!item) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: '论文不存在',
      });
    }

    return {
      id: item.id,
      arxivId: item.arxivId,
      title: item.title,
      titleCn: item.titleCn,
      authors: item.authors,
      abstract: item.abstract,
      abstractCn: item.abstractCn,
      conclusions: item.conclusions,
      categories: item.categories,
      pdfUrl: item.pdfUrl,
      arxivUrl: item.arxivUrl,
      publishedAt: item.publishedAt,
      fetchedAt: item.fetchedAt,
      hotRank: item.hotRank,
    };
  }),

  /**
   * Get latest fetch job status
   */
  getLatestJob: protectedProcedure.query(async ({ ctx }) => {
    const job = await ctx.db.arxivFetchJob.findFirst({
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
   * Get paper statistics
   */
  stats: protectedProcedure.query(async ({ ctx }) => {
    const [total, weekCount, latestJob] = await Promise.all([
      ctx.db.arxivPaper.count(),
      ctx.db.arxivPaper.count({
        where: {
          fetchedAt: {
            gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          },
        },
      }),
      ctx.db.arxivFetchJob.findFirst({
        where: { status: 'COMPLETED' },
        orderBy: { completedAt: 'desc' },
      }),
    ]);

    return {
      total,
      weekCount,
      lastFetchedAt: latestJob?.completedAt ?? null,
    };
  }),

  /**
   * Get arXiv settings (admin only)
   */
  getSettings: adminProcedure.query(async ({ ctx }) => {
    // Get or create settings
    let settings = await ctx.db.arxivGlobalSettings.findFirst();

    if (!settings) {
      settings = await ctx.db.arxivGlobalSettings.create({
        data: {
          id: 'singleton',
          fetchFrequency: 'WEEKLY',
          categories: ['cs.AI', 'cs.LG', 'cs.CL', 'cs.CV'],
        },
      });
    }

    // Get last completed job time
    const lastJob = await ctx.db.arxivFetchJob.findFirst({
      where: { status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
    });

    // Calculate next scheduled time based on frequency
    const now = new Date();
    let nextScheduledAt: Date | null = null;
    if (settings.fetchFrequency === 'DAILY') {
      nextScheduledAt = new Date(now);
      nextScheduledAt.setUTCHours(3, 0, 0, 0);
      if (nextScheduledAt <= now) {
        nextScheduledAt.setDate(nextScheduledAt.getDate() + 1);
      }
    } else if (settings.fetchFrequency === 'WEEKLY') {
      // Next Monday 03:00 UTC
      nextScheduledAt = new Date(now);
      const dayOfWeek = nextScheduledAt.getUTCDay();
      const daysUntilMonday = dayOfWeek === 0 ? 1 : dayOfWeek === 1 ? 7 : 8 - dayOfWeek;
      nextScheduledAt.setDate(nextScheduledAt.getDate() + daysUntilMonday);
      nextScheduledAt.setUTCHours(3, 0, 0, 0);
    }

    return {
      fetchFrequency: settings.fetchFrequency,
      lastFetchedAt: lastJob?.completedAt ?? null,
      nextScheduledAt,
      categories: settings.categories,
    };
  }),

  /**
   * Update arXiv settings (admin only)
   */
  updateSettings: adminProcedure
    .input(updateSettingsInputSchema)
    .mutation(async ({ ctx, input }) => {
      const { fetchFrequency, categories } = input;

      // Update database settings
      let settings = await ctx.db.arxivGlobalSettings.findFirst();

      const updateData: { fetchFrequency?: 'WEEKLY' | 'DAILY'; categories?: string[] } = {};
      if (fetchFrequency) updateData.fetchFrequency = fetchFrequency;
      if (categories) updateData.categories = categories;

      if (!settings) {
        settings = await ctx.db.arxivGlobalSettings.create({
          data: {
            id: 'singleton',
            fetchFrequency: fetchFrequency ?? 'WEEKLY',
            categories: categories ?? ['cs.AI', 'cs.LG', 'cs.CL', 'cs.CV'],
          },
        });
      } else {
        settings = await ctx.db.arxivGlobalSettings.update({
          where: { id: settings.id },
          data: updateData,
        });
      }

      return {
        fetchFrequency: settings.fetchFrequency,
        lastFetchedAt: null,
        nextScheduledAt: null,
        categories: settings.categories,
      };
    }),

  /**
   * Cancel a running fetch job
   */
  cancelJob: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user.id ?? 'anonymous';

    // Find the running job
    const runningJob = await ctx.db.arxivFetchJob.findFirst({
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
      const cancelledEvent: ArxivProgressEvent = {
        id: eventId,
        jobId: runningJob.id,
        userId,
        type: 'CANCELLED',
        step: {
          name: '任务取消',
          current: 0,
          total: 6,
          status: 'FAILED',
        },
        message: '用户手动取消任务',
        timestamp,
      };

      // Publish to Redis
      const channel = getArxivProgressChannel(runningJob.id);
      await publishArxivToChannel(channel, cancelledEvent);

      // Persist to database
      await ctx.db.arxivProgressEvent.create({
        data: {
          id: eventId,
          jobId: runningJob.id,
          userId,
          type: 'CANCELLED',
          stepName: '任务取消',
          stepCurrent: 0,
          stepTotal: 6,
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
        query: `WorkflowType = 'arxivFetchWorkflow' AND ExecutionStatus = 'Running'`,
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
      await ctx.db.arxivFetchJob.update({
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

      await ctx.db.arxivFetchJob.update({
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
   * Trigger a new fetch job
   */
  triggerFetch: protectedProcedure.mutation(async ({ ctx }) => {
    // Check if there's already a job in progress
    const runningJob = await ctx.db.arxivFetchJob.findFirst({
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
      const workflowId = getWorkflowId('arxiv-fetch', userId);

      await client.workflow.start('arxivFetchWorkflow', {
        taskQueue: TASK_QUEUES.NODE,
        workflowId,
        args: [{ userId }],
      });

      // Wait briefly for the job to be created in the database
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Get the actual database job ID
      const newJob = await ctx.db.arxivFetchJob.findFirst({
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

  // ============================================
  // Progress Subscription Endpoints
  // ============================================

  /**
   * Subscribe to progress events for a job
   */
  subscribeProgress: protectedProcedure
    .input(subscribeProgressInputSchema)
    .subscription(async function* ({ ctx, input, signal }) {
      const { jobId, lastEventId } = input;
      const userId = ctx.session.user.id;

      // Verify user owns this job
      const job = await ctx.db.arxivFetchJob.findUnique({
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
        const lastEvent = await ctx.db.arxivProgressEvent.findUnique({
          where: { id: lastEventId },
          select: { createdAt: true },
        });

        if (lastEvent) {
          const historicalEvents = await ctx.db.arxivProgressEvent.findMany({
            where: {
              jobId,
              createdAt: { gt: lastEvent.createdAt },
            },
            orderBy: { createdAt: 'asc' },
          });

          for (const event of historicalEvents) {
            const progressEvent: ArxivProgressEvent = {
              id: event.id,
              jobId: event.jobId,
              userId: event.userId,
              type: event.type,
              step: {
                name: event.stepName ?? '',
                current: event.stepCurrent ?? 0,
                total: event.stepTotal ?? 0,
                status: event.stepStatus ?? 'PENDING',
              },
              message: event.message,
              detail: event.detail as ArxivProgressEvent['detail'],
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
        for await (const event of subscribeArxivProgressFromPubSub(jobId, abortController.signal)) {
          yield tracked(event.id, event);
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
      const job = await ctx.db.arxivFetchJob.findUnique({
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

      const events = await ctx.db.arxivProgressEvent.findMany({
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
            name: event.stepName ?? '',
            current: event.stepCurrent ?? 0,
            total: event.stepTotal ?? 0,
            status: event.stepStatus ?? 'PENDING',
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

    const activeJob = await ctx.db.arxivFetchJob.findFirst({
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
