/**
 * Search Router
 * T086-T087: GitHub repository search tRPC router
 */

import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { createTRPCRouter, protectedProcedure } from '~/server/api/trpc';
import { searchRepositories } from '~/workers/node/activities/github';

export const searchRouter = createTRPCRouter({
  /**
   * T087: Search GitHub repositories
   */
  repositories: protectedProcedure
    .input(
      z.object({
        query: z.string().min(1).max(256),
        limit: z.number().min(1).max(30).default(10),
      })
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      try {
        const results = await searchRepositories(input.query, input.limit);

        // Check which repos user is already subscribed to
        const subscriptions = await ctx.db.subscription.findMany({
          where: {
            userId,
            OR: results.map((r) => ({
              repoOwner: r.owner,
              repoName: r.name,
            })),
          },
          select: {
            repoOwner: true,
            repoName: true,
          },
        });

        const subscribedSet = new Set(subscriptions.map((s) => `${s.repoOwner}/${s.repoName}`));

        return results.map((repo) => ({
          ...repo,
          isSubscribed: subscribedSet.has(`${repo.owner}/${repo.name}`),
        }));
      } catch (error) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: error instanceof Error ? error.message : 'Search failed',
        });
      }
    }),
});
