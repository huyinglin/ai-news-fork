/**
 * Unit Tests for Rate Limiter Service
 * Tests Redis-based rate limiting for SMS verification
 */

import RedisMock from 'ioredis-mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashPhone } from '../phone-crypto';
import {
  acquireLock,
  checkRateLimit,
  getLockoutTime,
  getWaitTime,
  lockPhone,
  recordSend,
} from '../rate-limiter';

// Mock the Redis module
vi.mock('~/lib/redis', () => {
  const redis = new RedisMock();
  return {
    getRedis: () => redis,
  };
});

describe('rate-limiter', () => {
  const testPhone = '13800138000';
  let phoneHash: string;

  // Store original env values
  const originalHashSalt = process.env.PHONE_HASH_SALT;

  beforeEach(async () => {
    // Set test environment variables required for hashPhone
    process.env.PHONE_HASH_SALT = 'test-salt-for-phone-hashing';

    phoneHash = hashPhone(testPhone);

    // Get the mocked Redis instance and clear it
    const { getRedis } = await import('~/lib/redis');
    const redis = getRedis();
    await redis.flushall();
  });

  afterEach(() => {
    vi.clearAllMocks();
    // Restore original env values
    if (originalHashSalt !== undefined) {
      process.env.PHONE_HASH_SALT = originalHashSalt;
    } else {
      delete process.env.PHONE_HASH_SALT;
    }
  });

  describe('checkRateLimit', () => {
    it('should return allowed: true when no limits hit', async () => {
      const result = await checkRateLimit(phoneHash);

      expect(result.allowed).toBe(true);
      expect(result.reason).toBeUndefined();
      expect(result.waitSeconds).toBeUndefined();
    });

    it('should return allowed: false with reason "interval" within 60s', async () => {
      // Record a send first
      await recordSend(phoneHash);

      // Immediately check rate limit
      const result = await checkRateLimit(phoneHash);

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('interval');
      expect(result.waitSeconds).toBeGreaterThan(0);
      expect(result.waitSeconds).toBeLessThanOrEqual(60);
    });

    it('should allow send after 60s interval', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      // Record a send with timestamp 61 seconds ago
      const pastTime = Date.now() - 61000;
      await redis.set(`sms:rate:last:${phoneHash}`, pastTime.toString(), 'EX', 60);

      const result = await checkRateLimit(phoneHash);

      expect(result.allowed).toBe(true);
    });

    it('should return allowed: false with reason "hourly_limit" after 5 sends', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      // Simulate 5 sends in the hourly counter
      await redis.set(`sms:rate:hourly:${phoneHash}`, '5', 'EX', 3600);

      const result = await checkRateLimit(phoneHash);

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('hourly_limit');
    });

    it('should return allowed: false with reason "locked" when phone is locked', async () => {
      // Lock the phone
      await lockPhone(phoneHash);

      const result = await checkRateLimit(phoneHash);

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('locked');
      expect(result.waitSeconds).toBeGreaterThan(0);
    });

    it('should check lockout before interval check', async () => {
      // Lock the phone and record a recent send
      await lockPhone(phoneHash);
      await recordSend(phoneHash);

      const result = await checkRateLimit(phoneHash);

      // Should return locked, not interval
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('locked');
    });
  });

  describe('recordSend', () => {
    it('should correctly set Redis keys for last send', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      await recordSend(phoneHash);

      const lastSend = await redis.get(`sms:rate:last:${phoneHash}`);
      expect(lastSend).toBeTruthy();

      // Check TTL is set
      const ttl = await redis.ttl(`sms:rate:last:${phoneHash}`);
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(60);
    });

    it('should increment hourly counter', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      await recordSend(phoneHash);

      const count = await redis.get(`sms:rate:hourly:${phoneHash}`);
      expect(count).toBe('1');

      // Record another send
      await recordSend(phoneHash);

      const count2 = await redis.get(`sms:rate:hourly:${phoneHash}`);
      expect(count2).toBe('2');
    });

    it('should set hourly counter TTL on first send', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      await recordSend(phoneHash);

      const ttl = await redis.ttl(`sms:rate:hourly:${phoneHash}`);
      expect(ttl).toBeGreaterThan(3500); // Should be close to 3600
      expect(ttl).toBeLessThanOrEqual(3600);
    });

    it('should not reset hourly TTL on subsequent sends', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      await recordSend(phoneHash);
      const ttl1 = await redis.ttl(`sms:rate:hourly:${phoneHash}`);

      // Wait a bit to ensure time has passed
      await new Promise((resolve) => setTimeout(resolve, 1100));

      await recordSend(phoneHash);
      const ttl2 = await redis.ttl(`sms:rate:hourly:${phoneHash}`);

      // TTL should have decreased, not reset or stayed the same
      expect(ttl2).toBeLessThanOrEqual(ttl1);
      // The second send should not have reset the TTL to 3600
      expect(ttl2).toBeLessThan(3600);
    });
  });

  describe('lockPhone', () => {
    it('should set the lock key with correct TTL', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      await lockPhone(phoneHash);

      const lockValue = await redis.get(`sms:rate:lock:${phoneHash}`);
      expect(lockValue).toBe('1');

      const ttl = await redis.ttl(`sms:rate:lock:${phoneHash}`);
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(900); // 15 minutes
    });

    it('should prevent sends while locked', async () => {
      await lockPhone(phoneHash);

      const result = await checkRateLimit(phoneHash);
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('locked');
    });
  });

  describe('getLockoutTime', () => {
    it('should return 0 when not locked', async () => {
      const lockoutTime = await getLockoutTime(phoneHash);
      expect(lockoutTime).toBe(0);
    });

    it('should return remaining TTL when locked', async () => {
      await lockPhone(phoneHash);

      const lockoutTime = await getLockoutTime(phoneHash);
      expect(lockoutTime).toBeGreaterThan(0);
      expect(lockoutTime).toBeLessThanOrEqual(900);
    });
  });

  describe('acquireLock', () => {
    it('should return acquired: true and provide release function', async () => {
      const result = await acquireLock(phoneHash, 'send');

      expect(result.acquired).toBe(true);
      expect(result.release).toBeInstanceOf(Function);

      // Clean up
      await result.release();
    });

    it('should prevent concurrent lock acquisition', async () => {
      const lock1 = await acquireLock(phoneHash, 'send');
      expect(lock1.acquired).toBe(true);

      const lock2 = await acquireLock(phoneHash, 'send');
      expect(lock2.acquired).toBe(false);

      // Release first lock
      await lock1.release();

      // Now should be able to acquire
      const lock3 = await acquireLock(phoneHash, 'send');
      expect(lock3.acquired).toBe(true);

      await lock3.release();
    });

    it('should release lock correctly', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      const lock = await acquireLock(phoneHash, 'verify');
      expect(lock.acquired).toBe(true);

      const lockKey = `sms:dlock:verify:${phoneHash}`;
      const lockExists = await redis.exists(lockKey);
      expect(lockExists).toBe(1);

      // Release lock
      await lock.release();

      const lockExistsAfter = await redis.exists(lockKey);
      expect(lockExistsAfter).toBe(0);
    });

    it('should use different locks for different operations', async () => {
      const sendLock = await acquireLock(phoneHash, 'send');
      const verifyLock = await acquireLock(phoneHash, 'verify');

      // Both should succeed as they use different keys
      expect(sendLock.acquired).toBe(true);
      expect(verifyLock.acquired).toBe(true);

      await sendLock.release();
      await verifyLock.release();
    });

    it('should set lock TTL to prevent deadlocks', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      const lock = await acquireLock(phoneHash, 'send');
      const lockKey = `sms:dlock:send:${phoneHash}`;

      const ttl = await redis.ttl(lockKey);
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(10);

      await lock.release();
    });
  });

  describe('getWaitTime', () => {
    it('should return 0 when no restrictions', async () => {
      const waitTime = await getWaitTime(phoneHash);
      expect(waitTime).toBe(0);
    });

    it('should return lockout time if locked', async () => {
      await lockPhone(phoneHash);

      const waitTime = await getWaitTime(phoneHash);
      expect(waitTime).toBeGreaterThan(0);
      expect(waitTime).toBeLessThanOrEqual(900);
    });

    it('should return interval wait time if within 60s', async () => {
      await recordSend(phoneHash);

      const waitTime = await getWaitTime(phoneHash);
      expect(waitTime).toBeGreaterThan(0);
      expect(waitTime).toBeLessThanOrEqual(60);
    });

    it('should prioritize lockout over interval', async () => {
      await recordSend(phoneHash);
      await lockPhone(phoneHash);

      const waitTime = await getWaitTime(phoneHash);

      // Should be lockout time (900s), not interval time (~60s)
      expect(waitTime).toBeGreaterThan(60);
    });

    it('should return 0 after interval expires', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      // Record a send 61 seconds ago
      const pastTime = Date.now() - 61000;
      await redis.set(`sms:rate:last:${phoneHash}`, pastTime.toString(), 'EX', 60);

      const waitTime = await getWaitTime(phoneHash);
      expect(waitTime).toBe(0);
    });
  });
});
