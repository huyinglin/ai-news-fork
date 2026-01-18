/**
 * Activity Router
 * T14-T17: Activity tracking tRPC router
 * Provides endpoints for querying and fetching GitHub activity data
 */

import { WorkflowExecutionAlreadyStartedError } from '@temporalio/client';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { checkRateLimit } from '~/lib/rate-limit';
import { createTRPCRouter, protectedProcedure } from '~/server/api/trpc';
import { getTemporalClient, TASK_QUEUES } from '~/server/temporal-client';
import type { FetchActivityByDateInput, GenerateReportWorkflowInput } from '~/temporal/interfaces';
import { ActivityType } from '../../../../generated/prisma';

// Date string validation (YYYY-MM-DD format)
const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

// Subscription ID validation
const subscriptionIdSchema = z.string().cuid();

export const activityRouter = createTRPCRouter({
  /**
   * T15: Get activities by date range
   * Returns activity items for the user's subscriptions within a date range
   */
  getByDateRange: protectedProcedure
    .input(
      z.object({
        subscriptionIds: z.array(subscriptionIdSchema).max(50).optional(),
        startDate: z.date(),
        endDate: z.date(),
        types: z.array(z.nativeEnum(ActivityType)).optional(),
        cursor: z.string().optional(),
        limit: z.number().min(1).max(100).default(50),
      })
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      // Build where clause with ownership filter
      const subscriptionFilter = input.subscriptionIds?.length
        ? { id: { in: input.subscriptionIds }, userId }
        : { userId };

      // Get user's subscriptions first (for ownership verification)
      const userSubscriptions = await ctx.db.subscription.findMany({
        where: subscriptionFilter,
        select: { id: true, repoOwner: true, repoName: true },
      });

      if (userSubscriptions.length === 0) {
        return {
          items: [],
          nextCursor: undefined,
          coverage: { covered: [], missing: [], pending: [] },
        };
      }

      const subscriptionIds = userSubscriptions.map((s) => s.id);

      // Query activities with filters
      const activities = await ctx.db.activityItem.findMany({
        where: {
          subscriptionId: { in: subscriptionIds },
          deletedAt: null,
          createdAt: {
            gte: input.startDate,
            lte: input.endDate,
          },
          ...(input.types?.length ? { type: { in: input.types } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: input.limit + 1,
        cursor: input.cursor ? { id: input.cursor } : undefined,
        include: {
          subscription: {
            select: { repoOwner: true, repoName: true },
          },
        },
      });

      // Handle pagination
      let nextCursor: string | undefined;
      if (activities.length > input.limit) {
        const nextItem = activities.pop();
        nextCursor = nextItem?.id;
      }

      // Get coverage information
      const startDateStr = input.startDate.toISOString().slice(0, 10);
      const endDateStr = input.endDate.toISOString().slice(0, 10);

      const coverageRecords = await ctx.db.activityCoverage.findMany({
        where: {
          subscriptionId: { in: subscriptionIds },
          date: {
            gte: new Date(`${startDateStr}T00:00:00.000Z`),
            lte: new Date(`${endDateStr}T00:00:00.000Z`),
          },
        },
        select: { subscriptionId: true, date: true, itemCount: true },
      });

      // Build coverage map
      const coverageMap = new Map<string, number>();
      for (const record of coverageRecords) {
        const key = `${record.subscriptionId}:${record.date.toISOString().slice(0, 10)}`;
        coverageMap.set(key, record.itemCount);
      }

      // Calculate covered and missing dates per subscription
      const coverage = {
        covered: [] as string[],
        missing: [] as string[],
        pending: [] as string[], // TODO: Track pending workflows
      };

      // Generate all dates in range
      const currentDate = new Date(input.startDate);
      const endDate = new Date(input.endDate);
      while (currentDate <= endDate) {
        const dateKey = currentDate.toISOString().slice(0, 10);
        let allCovered = true;

        for (const subId of subscriptionIds) {
          const key = `${subId}:${dateKey}`;
          if (!coverageMap.has(key)) {
            allCovered = false;
            break;
          }
        }

        if (allCovered) {
          coverage.covered.push(dateKey);
        } else {
          coverage.missing.push(dateKey);
        }

        currentDate.setDate(currentDate.getDate() + 1);
      }

      return {
        items: activities.map((a) => ({
          id: a.id,
          subscriptionId: a.subscriptionId,
          type: a.type,
          externalId: a.externalId,
          title: a.title,
          url: a.url,
          author: a.author,
          authorAvatar: a.authorAvatar,
          state: a.state,
          commentCount: a.commentCount,
          createdAt: a.createdAt,
          updatedAt: a.updatedAt,
          repoOwner: a.subscription.repoOwner,
          repoName: a.subscription.repoName,
        })),
        nextCursor,
        coverage,
      };
    }),

  /**
   * T16: Fetch missing data for date range
   * Starts Temporal workflows to fetch activity data for missing dates
   */
  fetchMissingData: protectedProcedure
    .input(
      z.object({
        subscriptionIds: z.array(subscriptionIdSchema).min(1).max(10),
        dates: z.array(dateStringSchema).min(1).max(90),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      // Rate limit check
      await checkRateLimit(userId, 'mutation');

      // Verify ownership of all subscriptions
      const subscriptions = await ctx.db.subscription.findMany({
        where: {
          id: { in: input.subscriptionIds },
          userId, // Ownership filter
        },
        select: { id: true, repoOwner: true, repoName: true },
      });

      // Check if all requested subscriptions belong to user
      const foundIds = new Set(subscriptions.map((s) => s.id));
      const unauthorized = input.subscriptionIds.filter((id) => !foundIds.has(id));
      if (unauthorized.length > 0) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: `Unauthorized access to subscriptions: ${unauthorized.join(', ')}`,
        });
      }

      // Start workflows for each subscription-date combination
      const client = await getTemporalClient();
      const results: Array<{
        subscriptionId: string;
        date: string;
        workflowId: string;
        status: 'started' | 'already_running' | 'failed';
        error?: string;
      }> = [];

      for (const subscription of subscriptions) {
        for (const date of input.dates) {
          const workflowId = `fetch-activity:${subscription.id}:${date}`;

          try {
            const workflowInput: FetchActivityByDateInput = {
              subscriptionId: subscription.id,
              repoOwner: subscription.repoOwner,
              repoName: subscription.repoName,
              date,
            };

            await client.workflow.start('fetchActivityByDateWorkflow', {
              taskQueue: TASK_QUEUES.NODE,
              workflowId,
              args: [workflowInput],
              // Reject duplicate to prevent re-fetching in-progress dates
              workflowIdReusePolicy: 'REJECT_DUPLICATE' as const,
            });

            results.push({
              subscriptionId: subscription.id,
              date,
              workflowId,
              status: 'started',
            });
          } catch (error) {
            if (error instanceof WorkflowExecutionAlreadyStartedError) {
              results.push({
                subscriptionId: subscription.id,
                date,
                workflowId,
                status: 'already_running',
              });
            } else {
              const errorMessage = error instanceof Error ? error.message : String(error);
              results.push({
                subscriptionId: subscription.id,
                date,
                workflowId,
                status: 'failed',
                error: errorMessage,
              });
            }
          }
        }
      }

      return {
        total: results.length,
        started: results.filter((r) => r.status === 'started').length,
        alreadyRunning: results.filter((r) => r.status === 'already_running').length,
        failed: results.filter((r) => r.status === 'failed').length,
        workflows: results,
      };
    }),

  /**
   * T17: Get fetch status for workflows
   * Returns the current status of activity fetch workflows
   */
  getFetchStatus: protectedProcedure
    .input(
      z.object({
        workflowIds: z.array(z.string()).max(100),
      })
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      const client = await getTemporalClient();
      const results: Array<{
        workflowId: string;
        status: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'NOT_FOUND';
        result?: unknown;
        error?: string;
      }> = [];

      for (const workflowId of input.workflowIds) {
        try {
          const handle = client.workflow.getHandle(workflowId);
          const description = await handle.describe();

          let status: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' = 'RUNNING';
          let result: unknown;
          let error: string | undefined;

          switch (description.status.name) {
            case 'COMPLETED':
              status = 'COMPLETED';
              try {
                result = await handle.result();
              } catch {
                // Result might not be available
              }
              break;
            case 'FAILED':
              status = 'FAILED';
              error = 'Workflow failed';
              break;
            case 'CANCELLED':
              status = 'CANCELLED';
              break;
            default:
              status = 'RUNNING';
              break;
          }

          results.push({ workflowId, status, result, error });
        } catch {
          results.push({ workflowId, status: 'NOT_FOUND' });
        }
      }

      return results;
    }),

  /**
   * Get coverage summary for user's subscriptions
   */
  getCoverageSummary: protectedProcedure
    .input(
      z.object({
        subscriptionIds: z.array(subscriptionIdSchema).max(50).optional(),
        startDate: dateStringSchema,
        endDate: dateStringSchema,
      })
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      // Get user's subscriptions
      const subscriptionFilter = input.subscriptionIds?.length
        ? { id: { in: input.subscriptionIds }, userId }
        : { userId };

      const subscriptions = await ctx.db.subscription.findMany({
        where: subscriptionFilter,
        select: { id: true, repoOwner: true, repoName: true },
      });

      if (subscriptions.length === 0) {
        return [];
      }

      const start = new Date(`${input.startDate}T00:00:00.000Z`);
      const end = new Date(`${input.endDate}T00:00:00.000Z`);
      const totalDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

      const results = [];

      for (const subscription of subscriptions) {
        const coverageRecords = await ctx.db.activityCoverage.findMany({
          where: {
            subscriptionId: subscription.id,
            date: { gte: start, lte: end },
          },
        });

        const coveredDays = coverageRecords.length;
        const totalItems = coverageRecords.reduce((sum, r) => sum + r.itemCount, 0);

        results.push({
          subscriptionId: subscription.id,
          repoOwner: subscription.repoOwner,
          repoName: subscription.repoName,
          totalDays,
          coveredDays,
          missingDays: totalDays - coveredDays,
          totalItems,
          coveragePercent: Math.round((coveredDays / totalDays) * 100),
        });
      }

      return results;
    }),

  /**
   * T22: Generate activity report
   * Starts a Temporal workflow to generate an AI-powered activity report
   */
  generateReport: protectedProcedure
    .input(
      z.object({
        subscriptionId: subscriptionIdSchema,
        startDate: dateStringSchema,
        endDate: dateStringSchema,
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      // Rate limit check (more restrictive for AI report generation)
      await checkRateLimit(userId, 'mutation');

      // Verify ownership of the subscription
      const subscription = await ctx.db.subscription.findFirst({
        where: {
          id: input.subscriptionId,
          userId,
        },
        select: { id: true, repoOwner: true, repoName: true },
      });

      if (!subscription) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Subscription not found or access denied',
        });
      }

      // Validate date range (max 90 days)
      const startDate = new Date(input.startDate);
      const endDate = new Date(input.endDate);
      const daysDiff = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));

      if (daysDiff > 90) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Date range cannot exceed 90 days',
        });
      }

      if (startDate > endDate) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Start date must be before end date',
        });
      }

      // Generate unique workflow ID
      const timestamp = Date.now();
      const workflowId = `report:${subscription.id}:${input.startDate}:${input.endDate}:${timestamp}`;

      const client = await getTemporalClient();

      try {
        const workflowInput: GenerateReportWorkflowInput = {
          subscriptionId: subscription.id,
          userId,
          repoOwner: subscription.repoOwner,
          repoName: subscription.repoName,
          startDate: input.startDate,
          endDate: input.endDate,
        };

        await client.workflow.start('generateReportWorkflow', {
          taskQueue: TASK_QUEUES.NODE,
          workflowId,
          args: [workflowInput],
        });

        return {
          workflowId,
          status: 'started' as const,
          subscriptionId: subscription.id,
          repoOwner: subscription.repoOwner,
          repoName: subscription.repoName,
          startDate: input.startDate,
          endDate: input.endDate,
        };
      } catch (error) {
        if (error instanceof WorkflowExecutionAlreadyStartedError) {
          throw new TRPCError({
            code: 'CONFLICT',
            message:
              'A report generation is already in progress for this subscription and date range',
          });
        }

        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: `Failed to start report generation: ${errorMessage}`,
        });
      }
    }),

  /**
   * T22: Get report generation status
   * Returns the current status of a report generation workflow
   */
  getReportStatus: protectedProcedure
    .input(
      z.object({
        workflowId: z.string(),
      })
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      const client = await getTemporalClient();

      try {
        const handle = client.workflow.getHandle(input.workflowId);
        const description = await handle.describe();

        let status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' = 'RUNNING';
        let result: { reportId?: string; title?: string; error?: string } | undefined;

        switch (description.status.name) {
          case 'COMPLETED':
            status = 'COMPLETED';
            try {
              const workflowResult = await handle.result();
              result = workflowResult as { reportId?: string; title?: string; error?: string };
            } catch {
              // Result might not be available
            }
            break;
          case 'FAILED':
            status = 'FAILED';
            break;
          case 'CANCELLED':
            status = 'CANCELLED';
            break;
          default:
            status = 'RUNNING';
            break;
        }

        return {
          workflowId: input.workflowId,
          status,
          reportId: result?.reportId,
          title: result?.title,
          error: result?.error,
        };
      } catch {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Report generation workflow not found',
        });
      }
    }),
});
