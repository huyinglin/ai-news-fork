/**
 * Rate Limiting Configuration
 * Uses Upstash Redis for distributed rate limiting
 */

import { TRPCError } from '@trpc/server';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

/**
 * Rate limit types with their configurations
 */
export type RateLimitType = 'query' | 'mutation' | 'generateReport';

/**
 * Rate limit configurations
 * - query: 100 requests per minute (general queries)
 * - mutation: 30 requests per minute (data modifications)
 * - generateReport: 10 requests per hour (AI report generation)
 */
const RATE_LIMIT_CONFIG: Record<RateLimitType, { requests: number; window: string }> = {
  query: { requests: 100, window: '1m' },
  mutation: { requests: 30, window: '1m' },
  generateReport: { requests: 10, window: '1h' },
};

/**
 * Create Redis client for rate limiting
 * Returns null if Upstash credentials are not configured
 */
function createRedisClient(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    return null;
  }

  return new Redis({
    url,
    token,
  });
}

/**
 * Create rate limiters for different operation types
 */
function createRateLimiters(): Record<RateLimitType, Ratelimit> | null {
  const redis = createRedisClient();

  if (!redis) {
    console.warn('Rate limiting disabled: Upstash Redis credentials not configured');
    return null;
  }

  return {
    query: new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(
        RATE_LIMIT_CONFIG.query.requests,
        RATE_LIMIT_CONFIG.query.window as Parameters<typeof Ratelimit.slidingWindow>[1]
      ),
      analytics: true,
      prefix: 'ratelimit:query',
    }),
    mutation: new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(
        RATE_LIMIT_CONFIG.mutation.requests,
        RATE_LIMIT_CONFIG.mutation.window as Parameters<typeof Ratelimit.slidingWindow>[1]
      ),
      analytics: true,
      prefix: 'ratelimit:mutation',
    }),
    generateReport: new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(
        RATE_LIMIT_CONFIG.generateReport.requests,
        RATE_LIMIT_CONFIG.generateReport.window as Parameters<typeof Ratelimit.slidingWindow>[1]
      ),
      analytics: true,
      prefix: 'ratelimit:report',
    }),
  };
}

// Lazy initialization of rate limiters
let rateLimiters: Record<RateLimitType, Ratelimit> | null | undefined;

function getRateLimiters(): Record<RateLimitType, Ratelimit> | null {
  if (rateLimiters === undefined) {
    rateLimiters = createRateLimiters();
  }
  return rateLimiters;
}

/**
 * Check rate limit for a user and operation type
 * @param userId - The user's ID
 * @param type - The type of operation (query, mutation, generateReport)
 * @throws TRPCError with code TOO_MANY_REQUESTS if rate limit exceeded
 */
export async function checkRateLimit(userId: string, type: RateLimitType): Promise<void> {
  const limiters = getRateLimiters();

  // Skip rate limiting if not configured
  if (!limiters) {
    return;
  }

  const limiter = limiters[type];
  const identifier = `${userId}:${type}`;

  const result = await limiter.limit(identifier);

  if (!result.success) {
    const config = RATE_LIMIT_CONFIG[type];
    const resetInSeconds = Math.ceil((result.reset - Date.now()) / 1000);

    throw new TRPCError({
      code: 'TOO_MANY_REQUESTS',
      message: `Rate limit exceeded. Maximum ${config.requests} requests per ${config.window}. Try again in ${resetInSeconds} seconds.`,
    });
  }
}

/**
 * Get rate limit status for a user and operation type
 * @param userId - The user's ID
 * @param type - The type of operation
 * @returns Rate limit status or null if not configured
 */
export async function getRateLimitStatus(
  userId: string,
  type: RateLimitType
): Promise<{
  remaining: number;
  limit: number;
  reset: number;
} | null> {
  const limiters = getRateLimiters();

  if (!limiters) {
    return null;
  }

  const limiter = limiters[type];
  const identifier = `${userId}:${type}`;

  const result = await limiter.limit(identifier);
  // Note: This consumes one request; in production, use a separate check method

  return {
    remaining: result.remaining,
    limit: result.limit,
    reset: result.reset,
  };
}

/**
 * Reset rate limit for a user (admin only)
 * @param userId - The user's ID
 * @param type - The type of operation to reset
 */
export async function resetRateLimit(userId: string, type: RateLimitType): Promise<void> {
  const redis = createRedisClient();

  if (!redis) {
    return;
  }

  const prefix = `ratelimit:${type === 'generateReport' ? 'report' : type}`;
  const key = `${prefix}:${userId}:${type}`;

  await redis.del(key);
}

/**
 * Check if rate limiting is configured
 * @returns true if Upstash Redis credentials are set
 */
export function isRateLimitConfigured(): boolean {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  return Boolean(url && token);
}
