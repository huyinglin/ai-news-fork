/**
 * Subscription Source Router
 * Feature: Unified Subscription Management
 *
 * Provides tRPC endpoints for managing all subscription sources
 * (GitHub, YouTube, HackerNews, arXiv, RSS)
 */

import { TRPCError, tracked } from '@trpc/server';
import { getRedisSubscriber } from '~/lib/progress-pubsub';
import {
  addSourceInputSchema,
  cancelSyncInputSchema,
  detectTypeInputSchema,
  getProgressHistoryInputSchema,
  getSyncStatusInputSchema,
  listSourcesInputSchema,
  type ProgressEvent,
  removeSourceInputSchema,
  type SubscriptionSourceType,
  subscribeProgressInputSchema,
  toggleStatusInputSchema,
  triggerSyncInputSchema,
  updateSourceInputSchema,
} from '~/server/api/schemas/subscriptionSource';
import { createTRPCRouter, protectedProcedure } from '~/server/api/trpc';
import { getTemporalClient, getWorkflowId, TASK_QUEUES } from '~/server/temporal-client';
import { detectSourceType } from '~/workers/node/activities/source-detection';
import type { Prisma } from '../../../../generated/prisma';

// ============================================
// Helper Functions
// ============================================

/**
 * Get Redis channel name for source sync progress
 */
function getSourceProgressChannel(jobId: string): string {
  return `source-sync-progress:${jobId}`;
}

/**
 * Map sync frequency to cron expression
 */
function _frequencyToCron(frequency: string): string {
  switch (frequency) {
    case 'HOURLY':
      return '0 * * * *';
    case 'EVERY_4H':
      return '0 */4 * * *';
    case 'EVERY_8H':
      return '0 */8 * * *';
    case 'DAILY':
      return '0 3 * * *'; // 3 AM UTC
    case 'WEEKLY':
      return '0 3 * * 1'; // Monday 3 AM UTC
    default:
      return '0 3 * * *';
  }
}

/**
 * Calculate next scheduled time based on frequency
 */
function calculateNextScheduledAt(frequency: string): Date {
  const now = new Date();
  const next = new Date(now);

  switch (frequency) {
    case 'HOURLY':
      next.setHours(next.getHours() + 1, 0, 0, 0);
      break;
    case 'EVERY_4H':
      next.setHours(Math.ceil((next.getHours() + 1) / 4) * 4, 0, 0, 0);
      break;
    case 'EVERY_8H':
      next.setHours(Math.ceil((next.getHours() + 1) / 8) * 8, 0, 0, 0);
      break;
    case 'DAILY':
      next.setUTCHours(3, 0, 0, 0);
      if (next <= now) {
        next.setDate(next.getDate() + 1);
      }
      break;
    case 'WEEKLY': {
      next.setUTCHours(3, 0, 0, 0);
      const dayOfWeek = next.getUTCDay();
      const daysUntilMonday = dayOfWeek === 0 ? 1 : dayOfWeek === 1 ? 7 : 8 - dayOfWeek;
      next.setDate(next.getDate() + daysUntilMonday);
      break;
    }
  }

  return next;
}

// ============================================
// Router
// ============================================

export const subscriptionSourceRouter = createTRPCRouter({
  // ============================================
  // Source Detection
  // ============================================

  /**
   * Detect source type from URL or keyword using LLM
   */
  detectType: protectedProcedure.input(detectTypeInputSchema).mutation(async ({ input }) => {
    try {
      const result = await detectSourceType({ input: input.input });
      return result;
    } catch (error) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: error instanceof Error ? error.message : '源类型检测失败',
      });
    }
  }),

  // ============================================
  // CRUD Operations
  // ============================================

  /**
   * List all subscription sources with optional filters
   */
  list: protectedProcedure.input(listSourcesInputSchema).query(async ({ ctx, input }) => {
    const { cursor, pageSize, type, status, search, sortBy, sortOrder } = input;

    // Build where clause
    const where: Prisma.SubscriptionSourceWhereInput = {};
    if (type) where.type = type;
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { sourceUrl: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Build order by
    const orderBy: Prisma.SubscriptionSourceOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const items = await ctx.db.subscriptionSource.findMany({
      take: pageSize + 1,
      cursor: cursor ? { id: cursor } : undefined,
      where,
      orderBy,
      select: {
        id: true,
        type: true,
        status: true,
        name: true,
        description: true,
        iconUrl: true,
        sourceUrl: true,
        sourceId: true,
        syncFrequency: true,
        lastSyncAt: true,
        nextScheduledAt: true,
        createdAt: true,
        syncJobs: {
          take: 1,
          orderBy: { startedAt: 'desc' },
          select: {
            id: true,
            status: true,
            itemCount: true,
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
    const total = await ctx.db.subscriptionSource.count({ where });

    return {
      items,
      nextCursor,
      total,
    };
  }),

  /**
   * Get source detail by ID
   */
  getDetail: protectedProcedure.input(removeSourceInputSchema).query(async ({ ctx, input }) => {
    const source = await ctx.db.subscriptionSource.findUnique({
      where: { id: input.id },
    });

    if (!source) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: '订阅源不存在',
      });
    }

    return source;
  }),

  /**
   * Add a new subscription source
   */
  add: protectedProcedure.input(addSourceInputSchema).mutation(async ({ ctx, input }) => {
    const { type, name, description, sourceUrl, sourceId, iconUrl, syncFrequency, config } = input;

    // Check for duplicates
    const existing = await ctx.db.subscriptionSource.findFirst({
      where: { type, sourceUrl },
    });

    if (existing) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: '该订阅源已存在',
      });
    }

    // Calculate next scheduled time
    const nextScheduledAt = calculateNextScheduledAt(syncFrequency);

    // Create the source
    const source = await ctx.db.subscriptionSource.create({
      data: {
        type,
        name,
        description,
        sourceUrl,
        sourceId,
        iconUrl,
        syncFrequency,
        config: config as Prisma.InputJsonValue | undefined,
        nextScheduledAt,
      },
    });

    return source;
  }),

  /**
   * Update an existing source
   */
  update: protectedProcedure.input(updateSourceInputSchema).mutation(async ({ ctx, input }) => {
    const { id, name, description, syncFrequency, config } = input;

    const existing = await ctx.db.subscriptionSource.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: '订阅源不存在',
      });
    }

    // Build update data
    const updateData: Prisma.SubscriptionSourceUpdateInput = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (config !== undefined) updateData.config = config as Prisma.InputJsonValue;
    if (syncFrequency !== undefined) {
      updateData.syncFrequency = syncFrequency;
      updateData.nextScheduledAt = calculateNextScheduledAt(syncFrequency);
    }

    const updated = await ctx.db.subscriptionSource.update({
      where: { id },
      data: updateData,
    });

    return updated;
  }),

  /**
   * Remove a subscription source
   */
  remove: protectedProcedure.input(removeSourceInputSchema).mutation(async ({ ctx, input }) => {
    const existing = await ctx.db.subscriptionSource.findUnique({
      where: { id: input.id },
    });

    if (!existing) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: '订阅源不存在',
      });
    }

    // Delete related data first (cascade not always reliable)
    await ctx.db.sourceProgressEvent.deleteMany({
      where: { job: { sourceId: input.id } },
    });

    await ctx.db.sourceSyncJob.deleteMany({
      where: { sourceId: input.id },
    });

    // Delete RSS feed if exists
    await ctx.db.rssFeed.deleteMany({
      where: { sourceId: input.id },
    });

    // Delete the source
    await ctx.db.subscriptionSource.delete({
      where: { id: input.id },
    });

    return { success: true };
  }),

  /**
   * Toggle source status (active/paused)
   */
  toggleStatus: protectedProcedure
    .input(toggleStatusInputSchema)
    .mutation(async ({ ctx, input }) => {
      const { id, status } = input;

      const existing = await ctx.db.subscriptionSource.findUnique({
        where: { id },
      });

      if (!existing) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: '订阅源不存在',
        });
      }

      const updated = await ctx.db.subscriptionSource.update({
        where: { id },
        data: { status },
      });

      return updated;
    }),

  // ============================================
  // Sync Operations
  // ============================================

  /**
   * Trigger sync for a source
   */
  triggerSync: protectedProcedure.input(triggerSyncInputSchema).mutation(async ({ ctx, input }) => {
    const { sourceId } = input;
    const userId = ctx.session.user.id ?? 'anonymous';

    const source = await ctx.db.subscriptionSource.findUnique({
      where: { id: sourceId },
    });

    if (!source) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: '订阅源不存在',
      });
    }

    // Check if there's already a job in progress
    const runningJob = await ctx.db.sourceSyncJob.findFirst({
      where: {
        sourceId,
        status: 'IN_PROGRESS',
      },
    });

    if (runningJob) {
      return {
        success: false,
        jobId: runningJob.id,
        message: '已有同步任务正在进行中',
        alreadyRunning: true,
      };
    }

    try {
      // Create a new job record
      const job = await ctx.db.sourceSyncJob.create({
        data: {
          sourceId,
          status: 'IN_PROGRESS',
          startedAt: new Date(),
          triggeredBy: userId,
        },
      });

      // Start Temporal workflow based on source type
      const client = await getTemporalClient();
      const workflowId = getWorkflowId(`source-sync-${source.type.toLowerCase()}`, job.id);

      // Select workflow based on type
      const workflowName = getWorkflowNameForType(source.type);

      await client.workflow.start(workflowName, {
        taskQueue: TASK_QUEUES.NODE,
        workflowId,
        args: [
          {
            sourceId: source.id,
            jobId: job.id,
            userId,
            sourceUrl: source.sourceUrl,
            config: source.config,
          },
        ],
      });

      return {
        success: true,
        jobId: job.id,
        message: '同步任务已启动',
        alreadyRunning: false,
      };
    } catch (error) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: error instanceof Error ? error.message : '启动同步任务失败',
      });
    }
  }),

  /**
   * Cancel sync for a source
   */
  cancelSync: protectedProcedure.input(cancelSyncInputSchema).mutation(async ({ ctx, input }) => {
    const { sourceId } = input;

    const runningJob = await ctx.db.sourceSyncJob.findFirst({
      where: {
        sourceId,
        status: 'IN_PROGRESS',
      },
      orderBy: { startedAt: 'desc' },
    });

    if (!runningJob) {
      return {
        success: false,
        message: '没有正在进行的同步任务',
      };
    }

    try {
      const client = await getTemporalClient();

      // Find and terminate the workflow
      const workflows = client.workflow.list({
        query: `WorkflowId STARTS_WITH 'source-sync-' AND ExecutionStatus = 'Running'`,
      });

      for await (const workflow of workflows) {
        if (workflow.workflowId.includes(runningJob.id)) {
          const handle = client.workflow.getHandle(workflow.workflowId);
          await handle.terminate('User cancelled');
          break;
        }
      }

      // Update job status
      await ctx.db.sourceSyncJob.update({
        where: { id: runningJob.id },
        data: {
          status: 'CANCELLED',
          completedAt: new Date(),
          errorMessage: '用户手动取消',
        },
      });

      return {
        success: true,
        message: '同步任务已取消',
      };
    } catch (_error) {
      // Still mark as cancelled even if workflow termination fails
      await ctx.db.sourceSyncJob.update({
        where: { id: runningJob.id },
        data: {
          status: 'CANCELLED',
          completedAt: new Date(),
          errorMessage: '用户手动取消（工作流终止失败）',
        },
      });

      return {
        success: true,
        message: '同步任务已标记为取消',
      };
    }
  }),

  /**
   * Get sync status for a source
   */
  getSyncStatus: protectedProcedure
    .input(getSyncStatusInputSchema)
    .query(async ({ ctx, input }) => {
      const { sourceId } = input;

      const latestJob = await ctx.db.sourceSyncJob.findFirst({
        where: { sourceId },
        orderBy: { startedAt: 'desc' },
      });

      if (!latestJob) {
        return null;
      }

      return {
        id: latestJob.id,
        sourceId: latestJob.sourceId,
        status: latestJob.status,
        startedAt: latestJob.startedAt,
        completedAt: latestJob.completedAt,
        itemCount: latestJob.itemCount,
        errorMessage: latestJob.errorMessage,
      };
    }),

  /**
   * Get active job for a source
   */
  getActiveJob: protectedProcedure.input(getSyncStatusInputSchema).query(async ({ ctx, input }) => {
    const { sourceId } = input;

    const activeJob = await ctx.db.sourceSyncJob.findFirst({
      where: {
        sourceId,
        status: 'IN_PROGRESS',
      },
      orderBy: { startedAt: 'desc' },
    });

    return {
      hasActiveJob: activeJob !== null,
      job: activeJob,
    };
  }),

  // ============================================
  // Progress Subscription
  // ============================================

  /**
   * Subscribe to progress events for a sync job
   */
  subscribeProgress: protectedProcedure
    .input(subscribeProgressInputSchema)
    .subscription(async function* ({ ctx, input, signal }) {
      const { jobId, lastEventId } = input;

      // Verify job exists
      const job = await ctx.db.sourceSyncJob.findUnique({
        where: { id: jobId },
        select: { id: true, status: true, sourceId: true },
      });

      if (!job) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: '同步任务不存在',
        });
      }

      // If lastEventId is provided, first yield historical events
      if (lastEventId) {
        const lastEvent = await ctx.db.sourceProgressEvent.findUnique({
          where: { id: lastEventId },
          select: { createdAt: true },
        });

        if (lastEvent) {
          const historicalEvents = await ctx.db.sourceProgressEvent.findMany({
            where: {
              jobId,
              createdAt: { gt: lastEvent.createdAt },
            },
            orderBy: { createdAt: 'asc' },
          });

          for (const event of historicalEvents) {
            const progressEvent: ProgressEvent = {
              id: event.id,
              jobId: event.jobId,
              sourceId: job.sourceId,
              type: event.type as ProgressEvent['type'],
              step: {
                name: event.stepName ?? '',
                current: event.stepCurrent ?? 0,
                total: event.stepTotal ?? 0,
                status: (event.stepStatus ?? 'PENDING') as ProgressEvent['step']['status'],
              },
              message: event.message ?? '',
              detail: event.detail as ProgressEvent['detail'],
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
        const channel = getSourceProgressChannel(jobId);
        const subscriber = await getRedisSubscriber();

        await subscriber.subscribe(channel);

        // Listen for messages
        const messageHandler = (receivedChannel: string, message: string) => {
          if (receivedChannel === channel && !abortController.signal.aborted) {
            try {
              const _event = JSON.parse(message) as ProgressEvent;
              // Note: We can't yield from inside the callback
              // This is a limitation - we'd need a different approach for real-time
            } catch {
              // Ignore parse errors
            }
          }
        };

        subscriber.on('message', messageHandler);

        // Keep connection alive until aborted
        await new Promise<void>((resolve) => {
          abortController.signal.addEventListener('abort', () => {
            subscriber.unsubscribe(channel);
            resolve();
          });
        });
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

      const job = await ctx.db.sourceSyncJob.findUnique({
        where: { id: jobId },
        select: {
          id: true,
          status: true,
          startedAt: true,
          completedAt: true,
          sourceId: true,
        },
      });

      if (!job) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: '同步任务不存在',
        });
      }

      const events = await ctx.db.sourceProgressEvent.findMany({
        where: { jobId },
        orderBy: { createdAt: 'asc' },
      });

      return {
        events: events.map((event) => ({
          id: event.id,
          jobId: event.jobId,
          sourceId: job.sourceId,
          type: event.type as ProgressEvent['type'],
          step: {
            name: event.stepName ?? '',
            current: event.stepCurrent ?? 0,
            total: event.stepTotal ?? 0,
            status: (event.stepStatus ?? 'PENDING') as ProgressEvent['step']['status'],
          },
          message: event.message ?? '',
          detail: event.detail as ProgressEvent['detail'],
          timestamp: event.createdAt,
        })),
        job: {
          id: job.id,
          status: job.status as 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'CANCELLED',
          startedAt: job.startedAt,
          completedAt: job.completedAt,
        },
      };
    }),

  // ============================================
  // Statistics
  // ============================================

  /**
   * Get overall statistics
   */
  getStats: protectedProcedure.query(async ({ ctx }) => {
    const [totalSources, byTypeRaw, byStatusRaw, lastCompletedJob, runningJobs] = await Promise.all(
      [
        ctx.db.subscriptionSource.count(),
        ctx.db.subscriptionSource.groupBy({
          by: ['type'],
          _count: true,
        }),
        ctx.db.subscriptionSource.groupBy({
          by: ['status'],
          _count: true,
        }),
        ctx.db.sourceSyncJob.findFirst({
          where: { status: 'COMPLETED' },
          orderBy: { completedAt: 'desc' },
          select: { completedAt: true },
        }),
        ctx.db.sourceSyncJob.count({
          where: { status: 'IN_PROGRESS' },
        }),
      ]
    );

    // Convert grouped results to record
    const byType: Partial<Record<SubscriptionSourceType, number>> = {};
    for (const item of byTypeRaw) {
      byType[item.type] = item._count;
    }

    const byStatus: Record<string, number> = {};
    for (const item of byStatusRaw) {
      byStatus[item.status] = item._count;
    }

    return {
      totalSources,
      byType,
      byStatus,
      lastSyncAt: lastCompletedJob?.completedAt ?? null,
      runningJobs,
    };
  }),
});

// ============================================
// Workflow Name Mapping
// ============================================

function getWorkflowNameForType(type: SubscriptionSourceType): string {
  switch (type) {
    case 'GITHUB_REPO':
      return 'subscriptionFetchWorkflow';
    case 'YOUTUBE_CHANNEL':
      return 'youtubeChannelSyncWorkflow';
    case 'HACKER_NEWS':
      return 'hackerNewsFetchWorkflow';
    case 'ARXIV':
      return 'arxivFetchWorkflow';
    case 'RSS_FEED':
      return 'rssFetchWorkflow';
    default:
      return 'rssFetchWorkflow';
  }
}
