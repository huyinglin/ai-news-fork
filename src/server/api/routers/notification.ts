/**
 * Notification Router
 * T093-T096: Notification management tRPC router
 * Also includes SystemNotification management for global system alerts
 */

import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { createTRPCRouter, protectedProcedure } from '~/server/api/trpc';
import { NotificationStatus, NotificationType } from '../../../../generated/prisma';

export const notificationRouter = createTRPCRouter({
  // ============================================
  // SystemNotification procedures (global system alerts)
  // ============================================

  /**
   * Get unread system notifications
   */
  getUnread: protectedProcedure
    .input(z.object({ limit: z.number().min(1).max(50).default(20) }).optional())
    .query(async ({ ctx, input }) => {
      return ctx.db.systemNotification.findMany({
        where: {
          isRead: false,
          isDismissed: false,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        orderBy: { createdAt: 'desc' },
        take: input?.limit ?? 20,
        select: {
          id: true,
          type: true,
          title: true,
          message: true,
          actionUrl: true,
          source: true,
          createdAt: true,
        },
      });
    }),

  /**
   * Get unread system notification count
   */
  getUnreadCount: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.systemNotification.count({
      where: {
        isRead: false,
        isDismissed: false,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
    });
  }),

  /**
   * Mark system notification as read
   */
  markRead: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.systemNotification.update({
        where: { id: input.id },
        data: { isRead: true },
      });
      return { success: true };
    }),

  /**
   * Dismiss system notification
   */
  dismiss: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.systemNotification.update({
        where: { id: input.id },
        data: { isDismissed: true },
      });
      return { success: true };
    }),

  /**
   * Mark all system notifications as read
   */
  markAllRead: protectedProcedure.mutation(async ({ ctx }) => {
    await ctx.db.systemNotification.updateMany({
      where: { isRead: false },
      data: { isRead: true },
    });
    return { success: true };
  }),

  // ============================================
  // User Notification procedures (report-based notifications)
  // ============================================

  /**
   * T094: List notifications with cursor pagination
   * Note: For site notifications, "unread" means SENT status (not yet marked as READ)
   */
  list: protectedProcedure
    .input(
      z.object({
        limit: z.number().min(1).max(100).default(20),
        cursor: z.string().optional(),
        unreadOnly: z.boolean().default(false),
      })
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      // Only show SITE notifications (EMAIL notifications are not displayed in UI)
      const whereClause: {
        userId: string;
        type: NotificationType;
        status?: NotificationStatus;
      } = {
        userId,
        type: NotificationType.SITE,
      };

      // "Unread" for site notifications = SENT status (not yet READ)
      if (input.unreadOnly) {
        whereClause.status = NotificationStatus.SENT;
      }

      const notifications = await ctx.db.notification.findMany({
        where: whereClause,
        take: input.limit + 1,
        cursor: input.cursor ? { id: input.cursor } : undefined,
        orderBy: { createdAt: 'desc' },
        include: {
          report: {
            select: {
              id: true,
              title: true,
              summary: true,
            },
          },
        },
      });

      let nextCursor: string | undefined;
      if (notifications.length > input.limit) {
        const nextItem = notifications.pop();
        nextCursor = nextItem?.id;
      }

      return {
        items: notifications,
        nextCursor,
      };
    }),

  /**
   * Get unread count (SENT status for SITE notifications)
   */
  unreadCount: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    if (!userId) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
    }

    const count = await ctx.db.notification.count({
      where: {
        userId,
        type: NotificationType.SITE,
        status: NotificationStatus.SENT,
      },
    });

    return { count };
  }),

  /**
   * T095: Mark a notification as read
   */
  markAsRead: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      const notification = await ctx.db.notification.findFirst({
        where: {
          id: input.id,
          userId,
        },
      });

      if (!notification) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Notification not found',
        });
      }

      await ctx.db.notification.update({
        where: { id: input.id },
        data: { status: NotificationStatus.READ },
      });

      return { success: true };
    }),

  /**
   * T096: Mark all notifications as read
   */
  markAllAsRead: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    if (!userId) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
    }

    // Mark all SENT site notifications as READ
    const result = await ctx.db.notification.updateMany({
      where: {
        userId,
        type: NotificationType.SITE,
        status: NotificationStatus.SENT,
      },
      data: { status: NotificationStatus.READ },
    });

    return { count: result.count };
  }),

  /**
   * Delete a notification
   */
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'User ID not found' });
      }

      const notification = await ctx.db.notification.findFirst({
        where: {
          id: input.id,
          userId,
        },
      });

      if (!notification) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Notification not found',
        });
      }

      await ctx.db.notification.delete({
        where: { id: input.id },
      });

      return { success: true };
    }),
});
