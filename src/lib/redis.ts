/**
 * Redis Client Singleton
 * T005: Redis client for SMS verification codes, rate limiting, and distributed locks
 */

import Redis from 'ioredis';

let redis: Redis | null = null;

/**
 * Get the Redis client instance (singleton)
 * Lazily connects to Redis on first use
 */
export function getRedis(): Redis {
  if (!redis) {
    const redisUrl = process.env.REDIS_URL;

    if (!redisUrl) {
      throw new Error('REDIS_URL environment variable is not set');
    }

    redis = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
      retryStrategy: (times) => {
        if (times > 3) {
          return null; // Stop retrying
        }
        return Math.min(times * 200, 2000); // Exponential backoff
      },
    });

    redis.on('error', (err) => {
      console.error('[Redis] Connection error:', err.message);
    });

    redis.on('connect', () => {
      console.info('[Redis] Connected successfully');
    });
  }

  return redis;
}

/**
 * Close the Redis connection (for cleanup)
 */
export async function closeRedis(): Promise<void> {
  if (redis) {
    await redis.quit();
    redis = null;
  }
}
