/**
 * Dashboard Router
 * Feature: Dashboard Activity Record System
 *
 * Provides tRPC endpoints for fetching dashboard activities and statistics
 */

import { z } from 'zod';
import { createTRPCRouter, protectedProcedure } from '~/server/api/trpc';
import { DashboardActivityType } from '../../../../generated/prisma';

// ============================================
// Input Schemas
// ============================================

const getRecentActivitiesInputSchema = z.object({
  limit: z.number().min(1).max(50).default(10),
  cursor: z.string().cuid().optional(),
  types: z.array(z.nativeEnum(DashboardActivityType)).optional(),
});

const getStatsInputSchema = z.object({
  period: z.enum(['today', 'week', 'month']).default('today'),
});

const getActivityDetailInputSchema = z.object({
  id: z.string().cuid(),
});

// ============================================
// Router
// ============================================

export const dashboardRouter = createTRPCRouter({
  /**
   * Get recent dashboard activities with cursor pagination
   */
  getRecentActivities: protectedProcedure
    .input(getRecentActivitiesInputSchema)
    .query(async ({ ctx, input }) => {
      const { limit, cursor, types } = input;

      const activities = await ctx.db.dashboardActivity.findMany({
        take: limit + 1,
        cursor: cursor ? { id: cursor } : undefined,
        orderBy: { completedAt: 'desc' },
        where: types?.length ? { type: { in: types } } : undefined,
        select: {
          id: true,
          type: true,
          status: true,
          title: true,
          summary: true,
          itemCount: true,
          contentType: true,
          contentId: true,
          contentIds: true,
          completedAt: true,
          errorMessage: true,
        },
      });

      let nextCursor: string | undefined;
      if (activities.length > limit) {
        const nextItem = activities.pop();
        nextCursor = nextItem?.id;
      }

      return {
        activities,
        nextCursor,
      };
    }),

  /**
   * Get dashboard statistics by period
   */
  getStats: protectedProcedure.input(getStatsInputSchema).query(async ({ ctx, input }) => {
    const now = new Date();
    let startDate: Date;

    switch (input.period) {
      case 'today':
        startDate = new Date(now);
        startDate.setHours(0, 0, 0, 0);
        break;
      case 'week':
        startDate = new Date(now);
        startDate.setDate(startDate.getDate() - 7);
        break;
      case 'month':
        startDate = new Date(now);
        startDate.setMonth(startDate.getMonth() - 1);
        break;
    }

    const [totalActivities, byType, totalItems, successCount, failedCount] = await Promise.all([
      // Total activity count
      ctx.db.dashboardActivity.count({
        where: { completedAt: { gte: startDate } },
      }),
      // Group by type
      ctx.db.dashboardActivity.groupBy({
        by: ['type'],
        where: { completedAt: { gte: startDate } },
        _count: true,
      }),
      // Sum of items
      ctx.db.dashboardActivity.aggregate({
        where: { completedAt: { gte: startDate } },
        _sum: { itemCount: true },
      }),
      // Success count
      ctx.db.dashboardActivity.count({
        where: { completedAt: { gte: startDate }, status: 'SUCCESS' },
      }),
      // Failed count
      ctx.db.dashboardActivity.count({
        where: { completedAt: { gte: startDate }, status: 'FAILED' },
      }),
    ]);

    return {
      totalActivities,
      totalItems: totalItems._sum.itemCount ?? 0,
      successCount,
      failedCount,
      byType: byType.map((g) => ({ type: g.type, count: g._count })),
    };
  }),

  /**
   * Get activity detail for navigation
   */
  getActivityDetail: protectedProcedure
    .input(getActivityDetailInputSchema)
    .query(async ({ ctx, input }) => {
      const activity = await ctx.db.dashboardActivity.findUnique({
        where: { id: input.id },
      });

      if (!activity) {
        throw new Error('Activity not found');
      }

      return activity;
    }),
});
