/**
 * Hacker News tRPC Router Contract
 *
 * Feature: 005-hackernews-aggregator
 * Date: 2026-01-05
 *
 * 此文件定义 API 契约，实际实现在 src/server/api/routers/hackerNews.ts
 */

import { z } from 'zod';

// ============================================
// Input Schemas
// ============================================

/**
 * 新闻列表查询参数
 */
export const listNewsInputSchema = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(10).max(50).default(20),
  sortBy: z.enum(['hotRank', 'fetchedAt', 'hnScore']).default('hotRank'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

/**
 * 新闻搜索参数
 */
export const searchNewsInputSchema = z.object({
  keyword: z.string().min(1).max(100).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(10).max(50).default(20),
});

/**
 * 新闻详情查询参数
 */
export const getNewsDetailInputSchema = z.object({
  id: z.string().cuid(),
});

/**
 * 全局设置更新参数（管理员）
 */
export const updateSettingsInputSchema = z.object({
  fetchFrequency: z.enum(['DAILY', 'EVERY_4H', 'EVERY_8H']),
});

// ============================================
// Output Schemas
// ============================================

/**
 * 新闻列表项
 */
export const newsListItemSchema = z.object({
  id: z.string(),
  hnStoryId: z.number(),
  title: z.string(),
  url: z.string().nullable(),
  summary: z.string().nullable(),
  hnScore: z.number(),
  commentCount: z.number(),
  author: z.string().nullable(),
  hnPublishedAt: z.date(),
  fetchedAt: z.date(),
  hotRank: z.number(),
  contentAvailable: z.boolean(),
});

/**
 * 新闻列表响应
 */
export const listNewsOutputSchema = z.object({
  items: z.array(newsListItemSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  totalPages: z.number(),
});

/**
 * 新闻详情
 */
export const newsDetailSchema = z.object({
  id: z.string(),
  hnStoryId: z.number(),
  title: z.string(),
  url: z.string().nullable(),
  content: z.string().nullable(),
  summary: z.string().nullable(),
  hnScore: z.number(),
  commentCount: z.number(),
  author: z.string().nullable(),
  hnPublishedAt: z.date(),
  fetchedAt: z.date(),
  hotRank: z.number(),
  contentAvailable: z.boolean(),
});

/**
 * 抓取任务状态
 */
export const fetchJobStatusSchema = z.object({
  id: z.string(),
  status: z.enum(['IN_PROGRESS', 'COMPLETED', 'FAILED']),
  startedAt: z.date(),
  completedAt: z.date().nullable(),
  itemCount: z.number(),
  errorMessage: z.string().nullable(),
});

/**
 * 全局设置
 */
export const globalSettingsSchema = z.object({
  fetchFrequency: z.enum(['DAILY', 'EVERY_4H', 'EVERY_8H']),
  lastFetchedAt: z.date().nullable(),
  nextScheduledAt: z.date().nullable(),
});

/**
 * 触发抓取响应
 */
export const triggerFetchOutputSchema = z.object({
  success: z.boolean(),
  jobId: z.string().optional(),
  message: z.string(),
  alreadyRunning: z.boolean().optional(),
});

// ============================================
// Router Procedures Contract
// ============================================

/**
 * hackerNews.list
 * 获取新闻列表（按热度或时间排序）
 *
 * @auth 需要登录
 * @input listNewsInputSchema
 * @output listNewsOutputSchema
 */

/**
 * hackerNews.search
 * 搜索新闻（关键词 + 时间范围）
 *
 * @auth 需要登录
 * @input searchNewsInputSchema
 * @output listNewsOutputSchema
 */

/**
 * hackerNews.getDetail
 * 获取单条新闻详情
 *
 * @auth 需要登录
 * @input getNewsDetailInputSchema
 * @output newsDetailSchema
 */

/**
 * hackerNews.triggerFetch
 * 手动触发抓取（任意登录用户）
 *
 * @auth 需要登录
 * @input void
 * @output triggerFetchOutputSchema
 */

/**
 * hackerNews.getLatestJob
 * 获取最新抓取任务状态
 *
 * @auth 需要登录
 * @input void
 * @output fetchJobStatusSchema | null
 */

/**
 * hackerNews.getSettings
 * 获取全局设置（管理员）
 *
 * @auth 需要管理员
 * @input void
 * @output globalSettingsSchema
 */

/**
 * hackerNews.updateSettings
 * 更新全局设置（管理员）
 *
 * @auth 需要管理员
 * @input updateSettingsInputSchema
 * @output globalSettingsSchema
 */

// ============================================
// Type Exports
// ============================================

export type ListNewsInput = z.infer<typeof listNewsInputSchema>;
export type SearchNewsInput = z.infer<typeof searchNewsInputSchema>;
export type GetNewsDetailInput = z.infer<typeof getNewsDetailInputSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsInputSchema>;

export type NewsListItem = z.infer<typeof newsListItemSchema>;
export type ListNewsOutput = z.infer<typeof listNewsOutputSchema>;
export type NewsDetail = z.infer<typeof newsDetailSchema>;
export type FetchJobStatus = z.infer<typeof fetchJobStatusSchema>;
export type GlobalSettings = z.infer<typeof globalSettingsSchema>;
export type TriggerFetchOutput = z.infer<typeof triggerFetchOutputSchema>;
