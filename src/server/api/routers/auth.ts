/**
 * Auth tRPC Router
 * T011: Create auth tRPC router with register, login, logout, me, updateProfile
 */

import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { createTRPCRouter, protectedProcedure, publicProcedure } from '~/server/api/trpc';
import { hashPassword, validatePasswordStrength } from '~/server/auth/password';

export const authRouter = createTRPCRouter({
  /**
   * Register a new user
   */
  register: publicProcedure
    .input(
      z.object({
        email: z.string().email('请输入有效的邮箱地址'),
        password: z.string().min(8, '密码至少需要8个字符'),
        name: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Validate password strength
      const passwordValidation = validatePasswordStrength(input.password);
      if (!passwordValidation.valid) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: passwordValidation.message,
        });
      }

      // Check if user already exists
      const existingUser = await ctx.db.user.findUnique({
        where: { email: input.email },
      });

      if (existingUser) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: '该邮箱已被注册',
        });
      }

      // Hash password and create user
      const hashedPassword = await hashPassword(input.password);

      const user = await ctx.db.user.create({
        data: {
          email: input.email,
          password: hashedPassword,
          name: input.name,
        },
        select: {
          id: true,
          email: true,
          name: true,
          createdAt: true,
        },
      });

      return { success: true, user };
    }),

  /**
   * Get current user profile
   */
  me: protectedProcedure.query(async ({ ctx }) => {
    const user = await ctx.db.user.findUnique({
      where: { id: ctx.session.user.id },
      select: {
        id: true,
        email: true,
        name: true,
        notifyPref: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            subscriptions: true,
            reports: true,
          },
        },
      },
    });

    if (!user) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: '用户不存在',
      });
    }

    return user;
  }),

  /**
   * Update user profile
   */
  updateProfile: protectedProcedure
    .input(
      z.object({
        name: z.string().optional(),
        notifyPref: z.enum(['SITE_ONLY', 'EMAIL_ONLY', 'BOTH', 'NONE']).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = await ctx.db.user.update({
        where: { id: ctx.session.user.id },
        data: {
          name: input.name,
          notifyPref: input.notifyPref,
        },
        select: {
          id: true,
          email: true,
          name: true,
          notifyPref: true,
          updatedAt: true,
        },
      });

      return user;
    }),

  /**
   * Update settings (notification preferences)
   */
  updateSettings: protectedProcedure
    .input(
      z.object({
        notifyPref: z.enum(['SITE_ONLY', 'EMAIL_ONLY', 'BOTH', 'NONE']),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = await ctx.db.user.update({
        where: { id: ctx.session.user.id },
        data: {
          notifyPref: input.notifyPref,
        },
        select: {
          id: true,
          notifyPref: true,
        },
      });

      return user;
    }),

  /**
   * Change password
   */
  changePassword: protectedProcedure
    .input(
      z.object({
        currentPassword: z.string(),
        newPassword: z.string().min(8, '新密码至少需要8个字符'),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Validate new password strength
      const passwordValidation = validatePasswordStrength(input.newPassword);
      if (!passwordValidation.valid) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: passwordValidation.message,
        });
      }

      // Get current user with password
      const user = await ctx.db.user.findUnique({
        where: { id: ctx.session.user.id },
      });

      if (!user) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: '用户不存在',
        });
      }

      // OAuth users without password cannot change password this way
      if (!user.password) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: '您的账户使用 Google 登录，无需设置密码',
        });
      }

      // Verify current password
      const { verifyPassword } = await import('~/server/auth/password');
      const isValid = await verifyPassword(input.currentPassword, user.password);

      if (!isValid) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: '当前密码不正确',
        });
      }

      // Hash and save new password
      const hashedPassword = await hashPassword(input.newPassword);
      await ctx.db.user.update({
        where: { id: ctx.session.user.id },
        data: { password: hashedPassword },
      });

      return { success: true };
    }),
});
