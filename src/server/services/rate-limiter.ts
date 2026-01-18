/**
 * Rate Limiter Service
 * T009: Redis-based rate limiting for SMS verification
 */

import { getRedis } from '~/lib/redis';

// Constants
const RATE_LIMIT_PREFIX = 'sms:rate:';
const LOCK_PREFIX = 'sms:dlock:';
const SEND_INTERVAL = 60; // 60 seconds between sends
const HOURLY_LIMIT = 5; // Max 5 sends per hour
const LOCKOUT_DURATION = 900; // 15 minutes lockout
const LOCK_TTL = 10; // 10 seconds for distributed lock

export interface RateLimitResult {
  allowed: boolean;
  waitSeconds?: number;
  reason?: 'interval' | 'hourly_limit' | 'locked';
}

export interface LockResult {
  acquired: boolean;
  release: () => Promise<void>;
}

/**
 * Check if sending is allowed based on rate limits
 */
export async function checkRateLimit(phoneHash: string): Promise<RateLimitResult> {
  const redis = getRedis();
  const now = Date.now();

  // Check lockout status
  const lockKey = `${RATE_LIMIT_PREFIX}lock:${phoneHash}`;
  const lockTTL = await redis.ttl(lockKey);
  if (lockTTL > 0) {
    return { allowed: false, waitSeconds: lockTTL, reason: 'locked' };
  }

  // Check 60-second interval
  const lastSendKey = `${RATE_LIMIT_PREFIX}last:${phoneHash}`;
  const lastSend = await redis.get(lastSendKey);
  if (lastSend) {
    const elapsed = Math.floor((now - parseInt(lastSend, 10)) / 1000);
    if (elapsed < SEND_INTERVAL) {
      return { allowed: false, waitSeconds: SEND_INTERVAL - elapsed, reason: 'interval' };
    }
  }

  // Check hourly limit
  const hourlyKey = `${RATE_LIMIT_PREFIX}hourly:${phoneHash}`;
  const hourlyCount = await redis.get(hourlyKey);
  if (hourlyCount && parseInt(hourlyCount, 10) >= HOURLY_LIMIT) {
    return { allowed: false, reason: 'hourly_limit' };
  }

  return { allowed: true };
}

/**
 * Record a successful send
 */
export async function recordSend(phoneHash: string): Promise<void> {
  const redis = getRedis();
  const now = Date.now();

  // Set last send time
  const lastSendKey = `${RATE_LIMIT_PREFIX}last:${phoneHash}`;
  await redis.set(lastSendKey, now.toString(), 'EX', SEND_INTERVAL);

  // Increment hourly counter
  const hourlyKey = `${RATE_LIMIT_PREFIX}hourly:${phoneHash}`;
  const count = await redis.incr(hourlyKey);
  if (count === 1) {
    await redis.expire(hourlyKey, 3600);
  }
}

/**
 * Lock phone for verification failures
 */
export async function lockPhone(phoneHash: string): Promise<void> {
  const redis = getRedis();
  const lockKey = `${RATE_LIMIT_PREFIX}lock:${phoneHash}`;
  await redis.set(lockKey, '1', 'EX', LOCKOUT_DURATION);
  console.warn('[RateLimiter] Phone locked due to too many failures', {
    phoneHash: phoneHash.slice(0, 8) + '...',
    lockoutSeconds: LOCKOUT_DURATION,
  });
}

/**
 * Get remaining lockout time
 */
export async function getLockoutTime(phoneHash: string): Promise<number> {
  const redis = getRedis();
  const lockKey = `${RATE_LIMIT_PREFIX}lock:${phoneHash}`;
  const ttl = await redis.ttl(lockKey);
  return ttl > 0 ? ttl : 0;
}

/**
 * Acquire a distributed lock for an operation
 */
export async function acquireLock(phoneHash: string, operation: string): Promise<LockResult> {
  const redis = getRedis();
  const lockKey = `${LOCK_PREFIX}${operation}:${phoneHash}`;
  const lockValue = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  // Try to acquire lock with NX and EX
  const acquired = await redis.set(lockKey, lockValue, 'EX', LOCK_TTL, 'NX');

  return {
    acquired: acquired === 'OK',
    release: async () => {
      // Use Lua script to ensure we only release our own lock
      const script = `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("del", KEYS[1])
        else
          return 0
        end
      `;
      await redis.eval(script, 1, lockKey, lockValue);
    },
  };
}

/**
 * Get time until next send is allowed
 */
export async function getWaitTime(phoneHash: string): Promise<number> {
  const redis = getRedis();
  const now = Date.now();

  // Check lockout first
  const lockKey = `${RATE_LIMIT_PREFIX}lock:${phoneHash}`;
  const lockTTL = await redis.ttl(lockKey);
  if (lockTTL > 0) {
    return lockTTL;
  }

  // Check last send interval
  const lastSendKey = `${RATE_LIMIT_PREFIX}last:${phoneHash}`;
  const lastSend = await redis.get(lastSendKey);
  if (lastSend) {
    const elapsed = Math.floor((now - parseInt(lastSend, 10)) / 1000);
    if (elapsed < SEND_INTERVAL) {
      return SEND_INTERVAL - elapsed;
    }
  }

  return 0;
}

export default {
  checkRateLimit,
  recordSend,
  lockPhone,
  getLockoutTime,
  acquireLock,
  getWaitTime,
};
