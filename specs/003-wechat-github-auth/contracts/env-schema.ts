/**
 * Environment Variables Schema - GitHub OAuth Extension
 * Feature: 003-wechat-github-auth
 *
 * 定义 GitHub OAuth 所需的环境变量 Zod Schema
 */

import { z } from 'zod';

/**
 * GitHub OAuth 环境变量 Schema
 *
 * 需要添加到 src/env.js 的 server 配置中
 */
export const githubEnvSchema = {
  /**
   * GitHub OAuth App Client ID
   * 从 GitHub Developer Settings > OAuth Apps 获取
   */
  AUTH_GITHUB_ID: z
    .string()
    .min(1, 'AUTH_GITHUB_ID is required')
    .optional(),

  /**
   * GitHub OAuth App Client Secret
   * 从 GitHub Developer Settings > OAuth Apps 获取
   */
  AUTH_GITHUB_SECRET: z
    .string()
    .min(1, 'AUTH_GITHUB_SECRET is required')
    .optional(),
};

/**
 * GitHub OAuth 环境变量运行时映射
 *
 * 需要添加到 src/env.js 的 runtimeEnv 配置中
 */
export const githubRuntimeEnv = {
  AUTH_GITHUB_ID: 'process.env.AUTH_GITHUB_ID',
  AUTH_GITHUB_SECRET: 'process.env.AUTH_GITHUB_SECRET',
};

/**
 * 示例 .env 配置
 *
 * ```bash
 * # GitHub OAuth
 * AUTH_GITHUB_ID="your-github-client-id"
 * AUTH_GITHUB_SECRET="your-github-client-secret"
 * ```
 */

/**
 * GitHub OAuth App 配置指南
 *
 * 1. 访问 https://github.com/settings/developers
 * 2. 点击 "New OAuth App"
 * 3. 填写以下信息：
 *
 * 开发环境：
 * - Application name: GitHub Sentinel (Dev)
 * - Homepage URL: http://localhost:3000
 * - Authorization callback URL: http://localhost:3000/api/auth/callback/github
 *
 * 生产环境：
 * - Application name: GitHub Sentinel
 * - Homepage URL: https://your-domain.com
 * - Authorization callback URL: https://your-domain.com/api/auth/callback/github
 *
 * 4. 创建后获取 Client ID 和 Client Secret
 * 5. 将它们添加到 .env 文件
 */
