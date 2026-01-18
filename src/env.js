import { createEnv } from '@t3-oss/env-nextjs';
import { z } from 'zod';

export const env = createEnv({
  /**
   * Server-side environment variables schema for GitHub Sentinel.
   */
  server: {
    // Database
    DATABASE_URL: z.string().url(),

    // NextAuth
    AUTH_SECRET: process.env.NODE_ENV === 'production' ? z.string() : z.string().optional(),

    // Google OAuth [R4: Validate format to prevent redirect URI mismatch]
    AUTH_GOOGLE_ID: z
      .string()
      .regex(/\.apps\.googleusercontent\.com$/, 'Must be a valid Google OAuth Client ID')
      .optional(),
    AUTH_GOOGLE_SECRET: z.string().optional(),

    // GitHub OAuth
    AUTH_GITHUB_ID: z.string().min(1, 'AUTH_GITHUB_ID is required').optional(),
    AUTH_GITHUB_SECRET: z.string().min(1, 'AUTH_GITHUB_SECRET is required').optional(),

    // GitHub API
    GITHUB_TOKEN: z.string().optional(),
    GITHUB_TOKENS: z.string().optional(), // Comma-separated for token pool

    // AI Service - Alibaba Cloud DashScope (Qwen + DeepSeek fallback)
    DASHSCOPE_API_KEY: z.string().optional(),

    // Firecrawl - Web scraping API for AI
    FIRECRAWL_API_KEY: z.string().optional(),

    // Twitter API (twitterapi.io)
    TWITTER_API_KEY: z.string().min(1).optional(),

    // Temporal
    TEMPORAL_ADDRESS: z.string().default('localhost:7233'),

    // Email SMTP
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.string().optional(),
    SMTP_SECURE: z.string().optional(),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),

    // Redis (optional)
    REDIS_URL: z.string().optional(),

    // Upstash Redis for Rate Limiting
    UPSTASH_REDIS_REST_URL: z.string().url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().optional(),

    // Encryption Key for Token Storage (64 hex chars = 256-bit)
    ENCRYPTION_KEY: z
      .string()
      .regex(/^[a-fA-F0-9]{64}$/, 'ENCRYPTION_KEY must be 64 hex characters (256-bit)')
      .optional(),

    // Aliyun SMS Service (Phone Auth)
    ALIYUN_ACCESS_KEY_ID: z.string().min(1).optional(),
    ALIYUN_ACCESS_KEY_SECRET: z.string().min(1).optional(),
    ALIYUN_SMS_SIGN_NAME: z.string().min(1).optional(),
    ALIYUN_SMS_TEMPLATE: z
      .string()
      .regex(/^SMS_\d+$/)
      .optional(),

    // Aliyun CAPTCHA
    ALIYUN_CAPTCHA_SCENE_ID: z.string().optional(),

    // Phone Encryption
    PHONE_ENCRYPTION_KEY: z.string().length(64).optional(),
    PHONE_HASH_SALT: z.string().min(1).optional(),

    // Application
    APP_URL: z.string().url().optional(),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

    // Admin Access (comma-separated emails)
    ADMIN_EMAILS: z.string().optional(),
  },

  /**
   * Client-side environment variables schema.
   */
  client: {
    // NEXT_PUBLIC_APP_URL: z.string().url().optional(),
    NEXT_PUBLIC_ALIYUN_CAPTCHA_PREFIX: z.string().optional(),
    NEXT_PUBLIC_ALIYUN_CAPTCHA_SCENE_ID: z.string().optional(),
  },

  /**
   * Runtime environment mapping.
   */
  runtimeEnv: {
    // Database
    DATABASE_URL: process.env.DATABASE_URL,

    // NextAuth
    AUTH_SECRET: process.env.AUTH_SECRET,

    // Google OAuth
    AUTH_GOOGLE_ID: process.env.AUTH_GOOGLE_ID,
    AUTH_GOOGLE_SECRET: process.env.AUTH_GOOGLE_SECRET,

    // GitHub OAuth
    AUTH_GITHUB_ID: process.env.AUTH_GITHUB_ID,
    AUTH_GITHUB_SECRET: process.env.AUTH_GITHUB_SECRET,

    // GitHub API
    GITHUB_TOKEN: process.env.GITHUB_TOKEN,
    GITHUB_TOKENS: process.env.GITHUB_TOKENS,

    // AI Service
    DASHSCOPE_API_KEY: process.env.DASHSCOPE_API_KEY,

    // Firecrawl
    FIRECRAWL_API_KEY: process.env.FIRECRAWL_API_KEY,

    // Twitter API
    TWITTER_API_KEY: process.env.TWITTER_API_KEY,

    // Temporal
    TEMPORAL_ADDRESS: process.env.TEMPORAL_ADDRESS,

    // Email SMTP
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    SMTP_SECURE: process.env.SMTP_SECURE,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,

    // Redis
    REDIS_URL: process.env.REDIS_URL,

    // Upstash Redis for Rate Limiting
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,

    // Encryption Key
    ENCRYPTION_KEY: process.env.ENCRYPTION_KEY,

    // Aliyun SMS
    ALIYUN_ACCESS_KEY_ID: process.env.ALIYUN_ACCESS_KEY_ID,
    ALIYUN_ACCESS_KEY_SECRET: process.env.ALIYUN_ACCESS_KEY_SECRET,
    ALIYUN_SMS_SIGN_NAME: process.env.ALIYUN_SMS_SIGN_NAME,
    ALIYUN_SMS_TEMPLATE: process.env.ALIYUN_SMS_TEMPLATE,
    ALIYUN_CAPTCHA_SCENE_ID: process.env.ALIYUN_CAPTCHA_SCENE_ID,

    // Phone Encryption
    PHONE_ENCRYPTION_KEY: process.env.PHONE_ENCRYPTION_KEY,
    PHONE_HASH_SALT: process.env.PHONE_HASH_SALT,

    // Client-side CAPTCHA
    NEXT_PUBLIC_ALIYUN_CAPTCHA_PREFIX: process.env.NEXT_PUBLIC_ALIYUN_CAPTCHA_PREFIX,
    NEXT_PUBLIC_ALIYUN_CAPTCHA_SCENE_ID: process.env.NEXT_PUBLIC_ALIYUN_CAPTCHA_SCENE_ID,

    // Application
    APP_URL: process.env.APP_URL,
    NODE_ENV: process.env.NODE_ENV,

    // Admin Access
    ADMIN_EMAILS: process.env.ADMIN_EMAILS,
  },

  /**
   * Skip validation for Docker builds.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,

  /**
   * Treat empty strings as undefined.
   */
  emptyStringAsUndefined: true,
});
