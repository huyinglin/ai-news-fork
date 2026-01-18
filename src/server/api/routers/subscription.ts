/**
 * Subscription Router
 * T039-T043: Subscription management tRPC router
 */

import { WorkflowExecutionAlreadyStartedError } from '@temporalio/client';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { createTRPCRouter, protectedProcedure } from '~/server/api/trpc';
import { getTemporalClient, getWorkflowId, TASK_QUEUES } from '~/server/temporal-client';
import { SubscriptionStatus, UpdateCycle } from '../../../../generated/prisma';

// Input validation schemas
const githubUrlSchema = z
  .string()
  .url()
  .refine(
    (url) => {
      const match = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/?$/);
      return match !== null;
    },
    { message: 'Must be a valid GitHub repository URL (e.g., https://github.com/owner/repo)' }
  );

const parseGitHubUrl = (url: string): { owner: string; name: string } => {
  const match = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/?$/);
  if (!match) {
    throw new Error('Invalid GitHub URL');
  }
  return { owner: match[1]!, name: match[2]!.replace(/\.git$/, '') };
};

export const subscriptionRouter = createTRPCRouter({
  /**
   * T040: List subscriptions with cursor pagination
   */
  list: protectedProcedure
    .input(
      z.object({
        limit: z.number().min(1).max(100).default(20),
        cursor: z.string().optional(),
        status: z.nativeEnum(SubscriptionStatus).optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      const limit = input.limit;
      const cursor = input.cursor;
      const status = input.status;

      const whereClause: { userId: string; status?: SubscriptionStatus } = {
        userId,
      };
      if (status) {
        whereClause.status = status;
      }

      const subscriptions = await ctx.db.subscription.findMany({
        where: whereClause,
        take: limit + 1,
        cursor: cursor ? { id: cursor } : undefined,
        orderBy: { createdAt: 'desc' },
        include: {
          updates: {
            select: { id: true },
            take: 1,
          },
        },
      });

      let nextCursor: string | undefined;
      if (subscriptions.length > limit) {
        const nextItem = subscriptions.pop();
        nextCursor = nextItem?.id;
      }

      // Add report count by counting updates (simplified)
      const items = subscriptions.map((sub) => ({
        ...sub,
        _count: {
          reports: sub.updates.length,
        },
      }));

      return {
        items,
        nextCursor,
      };
    }),

  /**
   * Get a single subscription by ID
   */
  getById: protectedProcedure.input(z.object({ id: z.string() })).query(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;
    if (!userId) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
    }

    const subscription = await ctx.db.subscription.findFirst({
      where: {
        id: input.id,
        userId,
      },
      include: {
        updates: {
          take: 5,
          orderBy: { fetchedAt: 'desc' },
        },
      },
    });

    if (!subscription) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Subscription not found',
      });
    }

    return subscription;
  }),

  /**
   * T041: Create subscription with GitHub URL validation
   */
  create: protectedProcedure
    .input(
      z.object({
        repoUrl: githubUrlSchema,
        updateCycle: z.nativeEnum(UpdateCycle).default(UpdateCycle.WEEKLY),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      const { owner, name } = parseGitHubUrl(input.repoUrl);

      // Check if already subscribed
      const existing = await ctx.db.subscription.findFirst({
        where: {
          userId,
          repoOwner: owner,
          repoName: name,
        },
      });

      if (existing) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'You are already subscribed to this repository',
        });
      }

      // TODO: Validate repository exists using GitHub API
      // This would call the validateRepository activity

      const subscription = await ctx.db.subscription.create({
        data: {
          userId,
          repoUrl: input.repoUrl,
          repoOwner: owner,
          repoName: name,
          updateCycle: input.updateCycle,
          status: SubscriptionStatus.ACTIVE,
        },
      });

      return subscription;
    }),

  /**
   * T042: Update subscription (cycle/status changes)
   */
  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        updateCycle: z.nativeEnum(UpdateCycle).optional(),
        status: z.nativeEnum(SubscriptionStatus).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      const id = input.id;
      const updateCycle = input.updateCycle;
      const updateStatus = input.status;

      // Verify ownership
      const existing = await ctx.db.subscription.findFirst({
        where: {
          id,
          userId,
        },
      });

      if (!existing) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Subscription not found',
        });
      }

      const updateData: { updateCycle?: UpdateCycle; status?: SubscriptionStatus } = {};
      if (updateCycle) updateData.updateCycle = updateCycle;
      if (updateStatus) updateData.status = updateStatus;

      const subscription = await ctx.db.subscription.update({
        where: { id },
        data: updateData,
      });

      return subscription;
    }),

  /**
   * T043: Delete subscription
   */
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      // Verify ownership
      const existing = await ctx.db.subscription.findFirst({
        where: {
          id: input.id,
          userId,
        },
      });

      if (!existing) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Subscription not found',
        });
      }

      // Delete subscription (this will cascade to related records based on schema)
      await ctx.db.subscription.delete({
        where: { id: input.id },
      });

      return { success: true };
    }),

  /**
   * Toggle subscription status (pause/resume)
   */
  toggleStatus: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      const existing = await ctx.db.subscription.findFirst({
        where: {
          id: input.id,
          userId,
        },
      });

      if (!existing) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Subscription not found',
        });
      }

      const newStatus =
        existing.status === SubscriptionStatus.ACTIVE
          ? SubscriptionStatus.PAUSED
          : SubscriptionStatus.ACTIVE;

      const subscription = await ctx.db.subscription.update({
        where: { id: input.id },
        data: { status: newStatus },
      });

      return subscription;
    }),

  /**
   * Get subscription statistics
   */
  stats: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    if (!userId) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
    }

    const [total, active, paused, error] = await Promise.all([
      ctx.db.subscription.count({
        where: { userId },
      }),
      ctx.db.subscription.count({
        where: { userId, status: SubscriptionStatus.ACTIVE },
      }),
      ctx.db.subscription.count({
        where: { userId, status: SubscriptionStatus.PAUSED },
      }),
      ctx.db.subscription.count({
        where: { userId, status: SubscriptionStatus.ERROR },
      }),
    ]);

    return { total, active, paused, error };
  }),

  /**
   * T059: Trigger manual update for a subscription
   * Starts the githubSentinelWorkflow for immediate processing
   */
  triggerUpdate: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      // Verify ownership and get subscription details
      const subscription = await ctx.db.subscription.findFirst({
        where: {
          id: input.id,
          userId,
        },
        include: {
          user: {
            select: {
              email: true,
              notifyPref: true,
            },
          },
        },
      });

      if (!subscription) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Subscription not found',
        });
      }

      if (subscription.status === SubscriptionStatus.PAUSED) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Cannot trigger update for paused subscription',
        });
      }

      // Start Temporal workflow
      const client = await getTemporalClient();
      const workflowId = getWorkflowId('sentinel-manual', input.id);

      try {
        const handle = await client.workflow.start('githubSentinelWorkflow', {
          taskQueue: TASK_QUEUES.NODE,
          workflowId,
          args: [
            {
              subscriptionId: subscription.id,
              userId: subscription.userId,
              repoOwner: subscription.repoOwner,
              repoName: subscription.repoName,
              repoUrl: subscription.repoUrl,
              userEmail: subscription.user.email,
              notifyPref: subscription.user.notifyPref,
            },
          ],
        });

        return {
          workflowId: handle.workflowId,
          status: 'STARTED',
        };
      } catch (error) {
        if (error instanceof WorkflowExecutionAlreadyStartedError) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'An update is already in progress for this subscription',
          });
        }
        throw error;
      }
    }),

  /**
   * T060: Get workflow status for a subscription
   * Queries Temporal for the current workflow status
   */
  getStatus: protectedProcedure
    .input(z.object({ workflowId: z.string() }))
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      const client = await getTemporalClient();

      try {
        const handle = client.workflow.getHandle(input.workflowId);
        const describe = await handle.describe();
        const status = describe.status.name;

        let errorMessage: string | null = null;

        // If workflow is completed or failed, try to get the result
        if (status === 'COMPLETED' || status === 'FAILED') {
          try {
            const result = await handle.result();
            // Check if the workflow returned an error in its result
            if (result && typeof result === 'object' && 'error' in result) {
              errorMessage = String(result.error);
            }
          } catch (resultError) {
            // If workflow failed, the result() call may throw with the failure reason
            if (resultError instanceof Error) {
              errorMessage = resultError.message;
            }
          }
        }

        return {
          workflowId: input.workflowId,
          status,
          startTime: describe.startTime?.toISOString() ?? null,
          closeTime: describe.closeTime?.toISOString() ?? null,
          error: errorMessage,
        };
      } catch {
        // Workflow not found or other error
        return {
          workflowId: input.workflowId,
          status: 'UNKNOWN',
          startTime: null,
          closeTime: null,
          error: null,
        };
      }
    }),
});
