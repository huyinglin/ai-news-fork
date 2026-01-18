/**
 * Report Router
 * T070-T071: Report management tRPC router
 */

import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { createTRPCRouter, protectedProcedure } from '~/server/api/trpc';
import type { Prisma } from '../../../../generated/prisma';

export const reportRouter = createTRPCRouter({
  /**
   * T070: List reports with search and pagination
   */
  list: protectedProcedure
    .input(
      z.object({
        // 分页
        page: z.number().min(1).default(1),
        pageSize: z.number().min(1).max(50).default(12),
        // 搜索
        search: z.string().optional(),
        dateFrom: z.date().optional(),
        dateTo: z.date().optional(),
        hasChanges: z.boolean().optional(),
        subscriptionId: z.string().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      const { page, pageSize, search, dateFrom, dateTo, hasChanges, subscriptionId } = input;

      // 构建 where 条件
      const whereClause: Prisma.ReportWhereInput = {
        userId,
        deletedAt: null,
      };

      // 搜索条件 (标题或内容)
      if (search) {
        whereClause.OR = [
          { title: { contains: search, mode: 'insensitive' } },
          { summary: { contains: search, mode: 'insensitive' } },
        ];
      }

      // 日期范围条件
      if (dateFrom || dateTo) {
        whereClause.createdAt = {};
        if (dateFrom) {
          whereClause.createdAt.gte = dateFrom;
        }
        if (dateTo) {
          // 设置为当天结束
          const endDate = new Date(dateTo);
          endDate.setHours(23, 59, 59, 999);
          whereClause.createdAt.lte = endDate;
        }
      }

      // 订阅筛选
      if (subscriptionId) {
        whereClause.repositoryUpdate = {
          subscriptionId,
        };
      }

      // 状态筛选 (hasChanges)
      if (hasChanges !== undefined) {
        whereClause.repositoryUpdate = {
          ...((whereClause.repositoryUpdate as object) ?? {}),
          hasChanges,
        };
      }

      // 获取总数
      const total = await ctx.db.report.count({ where: whereClause });

      // 获取分页数据
      const reports = await ctx.db.report.findMany({
        where: whereClause,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        include: {
          repositoryUpdate: {
            include: {
              subscription: {
                select: {
                  repoOwner: true,
                  repoName: true,
                  repoUrl: true,
                },
              },
            },
          },
        },
      });

      const items = reports
        .filter((report) => report.repositoryUpdate !== null)
        .map((report) => ({
          id: report.id,
          title: report.title,
          summary: report.summary,
          createdAt: report.createdAt,
          repoOwner: report.repositoryUpdate!.subscription.repoOwner,
          repoName: report.repositoryUpdate!.subscription.repoName,
          repoUrl: report.repositoryUpdate!.subscription.repoUrl,
          hasChanges: report.repositoryUpdate!.hasChanges,
        }));

      return {
        items,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
        },
      };
    }),

  /**
   * T071: Get a single report by ID
   */
  getById: protectedProcedure.input(z.object({ id: z.string() })).query(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;
    if (!userId) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
    }

    const report = await ctx.db.report.findFirst({
      where: {
        id: input.id,
        userId,
        deletedAt: null,
      },
      include: {
        repositoryUpdate: {
          include: {
            subscription: {
              select: {
                id: true,
                repoOwner: true,
                repoName: true,
                repoUrl: true,
              },
            },
          },
        },
      },
    });

    if (!report || !report.repositoryUpdate) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Report not found',
      });
    }

    return {
      id: report.id,
      title: report.title,
      content: report.content,
      summary: report.summary,
      createdAt: report.createdAt,
      subscriptionId: report.repositoryUpdate.subscription.id,
      repoOwner: report.repositoryUpdate.subscription.repoOwner,
      repoName: report.repositoryUpdate.subscription.repoName,
      repoUrl: report.repositoryUpdate.subscription.repoUrl,
      periodStart: report.repositoryUpdate.periodStart,
      periodEnd: report.repositoryUpdate.periodEnd,
      hasChanges: report.repositoryUpdate.hasChanges,
    };
  }),

  /**
   * Get report statistics
   */
  stats: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    if (!userId) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [total, recent] = await Promise.all([
      ctx.db.report.count({
        where: { userId, deletedAt: null },
      }),
      ctx.db.report.count({
        where: {
          userId,
          deletedAt: null,
          createdAt: { gte: thirtyDaysAgo },
        },
      }),
    ]);

    return { total, recent };
  }),

  /**
   * Delete (soft delete) a report
   */
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      const existing = await ctx.db.report.findFirst({
        where: {
          id: input.id,
          userId,
          deletedAt: null,
        },
      });

      if (!existing) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Report not found',
        });
      }

      await ctx.db.report.update({
        where: { id: input.id },
        data: { deletedAt: new Date() },
      });

      return { success: true };
    }),
});
