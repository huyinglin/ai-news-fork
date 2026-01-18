/**
 * Unit Tests for Verification Code Service
 * Tests code generation, storage, and verification using Redis
 */

import RedisMock from 'ioredis-mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashPhone } from '../phone-crypto';
import {
  deleteCode,
  generateCode,
  getCode,
  hasValidCode,
  incrementAttempts,
  markCodeUsed,
  storeCode,
  verifyCode,
} from '../verification-code';

// Mock the Redis module
vi.mock('~/lib/redis', () => {
  const redis = new RedisMock();
  return {
    getRedis: () => redis,
  };
});

describe('verification-code', () => {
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

  describe('generateCode', () => {
    it('should return 6-digit string', () => {
      const code = generateCode();

      expect(code).toBeTruthy();
      expect(code.length).toBe(6);
      expect(/^\d{6}$/.test(code)).toBe(true);
    });

    it('should generate different codes each time', () => {
      const codes = new Set<string>();

      for (let i = 0; i < 100; i++) {
        codes.add(generateCode());
      }

      // Should have generated at least 90 unique codes out of 100
      expect(codes.size).toBeGreaterThan(90);
    });

    it('should handle edge values correctly', () => {
      const codes: string[] = [];

      // Generate many codes to test edge cases
      for (let i = 0; i < 1000; i++) {
        codes.push(generateCode());
      }

      codes.forEach((code) => {
        const num = parseInt(code, 10);
        expect(num).toBeGreaterThanOrEqual(100000);
        expect(num).toBeLessThanOrEqual(999999);
        expect(code.length).toBe(6);
      });
    });

    it('should pad codes with leading zeros if needed', () => {
      // Generate many codes and check for proper padding
      const codes: string[] = [];
      for (let i = 0; i < 500; i++) {
        codes.push(generateCode());
      }

      // All codes should be exactly 6 digits
      codes.forEach((code) => {
        expect(code.length).toBe(6);
        expect(/^\d{6}$/.test(code)).toBe(true);
      });
    });
  });

  describe('storeCode', () => {
    it('should store hashed code in Redis', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      const code = '123456';
      await storeCode(phoneHash, code);

      const key = `sms:code:${phoneHash}`;
      const exists = await redis.exists(key);
      expect(exists).toBe(1);

      const storedData = await redis.hgetall(key);
      expect(storedData.code).toBeTruthy();
      expect(storedData.attempts).toBe('0');
      expect(storedData.used).toBe('false');
      expect(storedData.createdAt).toBeTruthy();
    });

    it('should set TTL on the code', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      await storeCode(phoneHash, '123456');

      const key = `sms:code:${phoneHash}`;
      const ttl = await redis.ttl(key);

      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(300); // 5 minutes
    });

    it('should store code hash, not plaintext', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      const code = '123456';
      await storeCode(phoneHash, code);

      const key = `sms:code:${phoneHash}`;
      const storedData = await redis.hgetall(key);

      // Stored code should not be plaintext
      expect(storedData.code).not.toBe(code);
      // Should be a hash (64 hex characters for SHA-256)
      expect(storedData.code?.length).toBe(64);
      expect(/^[0-9a-f]{64}$/.test(storedData.code || '')).toBe(true);
    });

    it('should overwrite existing code', async () => {
      const code1 = '111111';
      const code2 = '222222';

      await storeCode(phoneHash, code1);
      const stored1 = await getCode(phoneHash);

      await storeCode(phoneHash, code2);
      const stored2 = await getCode(phoneHash);

      expect(stored1?.codeHash).not.toBe(stored2?.codeHash);
    });
  });

  describe('getCode', () => {
    it('should return null when no code exists', async () => {
      const code = await getCode(phoneHash);
      expect(code).toBeNull();
    });

    it('should return stored code info', async () => {
      const testCode = '123456';
      await storeCode(phoneHash, testCode);

      const stored = await getCode(phoneHash);

      expect(stored).not.toBeNull();
      expect(stored?.codeHash).toBeTruthy();
      expect(stored?.attempts).toBe(0);
      expect(stored?.used).toBe(false);
      expect(stored?.createdAt).toBeGreaterThan(0);
    });

    it('should parse attempts correctly', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      await storeCode(phoneHash, '123456');

      const key = `sms:code:${phoneHash}`;
      await redis.hset(key, 'attempts', '3');

      const stored = await getCode(phoneHash);
      expect(stored?.attempts).toBe(3);
    });

    it('should parse used flag correctly', async () => {
      await storeCode(phoneHash, '123456');
      await markCodeUsed(phoneHash);

      const stored = await getCode(phoneHash);
      expect(stored?.used).toBe(true);
    });
  });

  describe('verifyCode', () => {
    it('should return valid: true for correct code', async () => {
      const code = '123456';
      await storeCode(phoneHash, code);

      const result = await verifyCode(phoneHash, code);

      expect(result.valid).toBe(true);
      expect(result.reason).toBeUndefined();
    });

    it('should return valid: false, reason: "invalid" for wrong code', async () => {
      await storeCode(phoneHash, '123456');

      const result = await verifyCode(phoneHash, '654321');

      expect(result.valid).toBe(false);
      expect(result.reason).toBe('invalid');
      expect(result.remainingAttempts).toBeDefined();
    });

    it('should return valid: false, reason: "expired" when no code exists', async () => {
      const result = await verifyCode(phoneHash, '123456');

      expect(result.valid).toBe(false);
      expect(result.reason).toBe('expired');
    });

    it('should return valid: false, reason: "used" when code is used', async () => {
      const code = '123456';
      await storeCode(phoneHash, code);
      await markCodeUsed(phoneHash);

      const result = await verifyCode(phoneHash, code);

      expect(result.valid).toBe(false);
      expect(result.reason).toBe('used');
    });

    it('should return valid: false, reason: "too_many_attempts" after max attempts', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      await storeCode(phoneHash, '123456');

      const key = `sms:code:${phoneHash}`;
      await redis.hset(key, 'attempts', '5');

      const result = await verifyCode(phoneHash, '123456');

      expect(result.valid).toBe(false);
      expect(result.reason).toBe('too_many_attempts');
      expect(result.remainingAttempts).toBe(0);
    });

    it('should increment attempts on failure', async () => {
      await storeCode(phoneHash, '123456');

      // First failed attempt
      const result1 = await verifyCode(phoneHash, '111111');
      expect(result1.valid).toBe(false);
      expect(result1.remainingAttempts).toBe(4);

      const stored1 = await getCode(phoneHash);
      expect(stored1?.attempts).toBe(1);

      // Second failed attempt
      const result2 = await verifyCode(phoneHash, '222222');
      expect(result2.valid).toBe(false);
      expect(result2.remainingAttempts).toBe(3);

      const stored2 = await getCode(phoneHash);
      expect(stored2?.attempts).toBe(2);
    });

    it('should not increment attempts on success', async () => {
      const code = '123456';
      await storeCode(phoneHash, code);

      const result = await verifyCode(phoneHash, code);
      expect(result.valid).toBe(true);

      const stored = await getCode(phoneHash);
      expect(stored?.attempts).toBe(0);
    });

    it('should calculate remaining attempts correctly', async () => {
      await storeCode(phoneHash, '123456');

      for (let i = 5; i > 0; i--) {
        const result = await verifyCode(phoneHash, '999999');
        expect(result.remainingAttempts).toBe(i - 1);
      }
    });
  });

  describe('markCodeUsed', () => {
    it('should set used flag to true', async () => {
      await storeCode(phoneHash, '123456');

      let stored = await getCode(phoneHash);
      expect(stored?.used).toBe(false);

      await markCodeUsed(phoneHash);

      stored = await getCode(phoneHash);
      expect(stored?.used).toBe(true);
    });

    it('should prevent reuse of code after marking as used', async () => {
      const code = '123456';
      await storeCode(phoneHash, code);
      await markCodeUsed(phoneHash);

      const result = await verifyCode(phoneHash, code);

      expect(result.valid).toBe(false);
      expect(result.reason).toBe('used');
    });
  });

  describe('incrementAttempts', () => {
    it('should increment attempts counter', async () => {
      await storeCode(phoneHash, '123456');

      const attempts1 = await incrementAttempts(phoneHash);
      expect(attempts1).toBe(1);

      const attempts2 = await incrementAttempts(phoneHash);
      expect(attempts2).toBe(2);

      const attempts3 = await incrementAttempts(phoneHash);
      expect(attempts3).toBe(3);
    });

    it('should update stored attempts value', async () => {
      await storeCode(phoneHash, '123456');

      await incrementAttempts(phoneHash);
      await incrementAttempts(phoneHash);

      const stored = await getCode(phoneHash);
      expect(stored?.attempts).toBe(2);
    });
  });

  describe('deleteCode', () => {
    it('should remove code from Redis', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      await storeCode(phoneHash, '123456');

      const key = `sms:code:${phoneHash}`;
      let exists = await redis.exists(key);
      expect(exists).toBe(1);

      await deleteCode(phoneHash);

      exists = await redis.exists(key);
      expect(exists).toBe(0);
    });

    it('should not throw error when deleting non-existent code', async () => {
      await expect(deleteCode(phoneHash)).resolves.not.toThrow();
    });
  });

  describe('hasValidCode', () => {
    it('should return true when valid code exists', async () => {
      await storeCode(phoneHash, '123456');

      const hasValid = await hasValidCode(phoneHash);
      expect(hasValid).toBe(true);
    });

    it('should return false when no code exists', async () => {
      const hasValid = await hasValidCode(phoneHash);
      expect(hasValid).toBe(false);
    });

    it('should return false when code is used', async () => {
      await storeCode(phoneHash, '123456');
      await markCodeUsed(phoneHash);

      const hasValid = await hasValidCode(phoneHash);
      expect(hasValid).toBe(false);
    });

    it('should return false when max attempts reached', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      await storeCode(phoneHash, '123456');

      const key = `sms:code:${phoneHash}`;
      await redis.hset(key, 'attempts', '5');

      const hasValid = await hasValidCode(phoneHash);
      expect(hasValid).toBe(false);
    });

    it('should return true when attempts below max', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      await storeCode(phoneHash, '123456');

      const key = `sms:code:${phoneHash}`;
      await redis.hset(key, 'attempts', '3');

      const hasValid = await hasValidCode(phoneHash);
      expect(hasValid).toBe(true);
    });
  });

  describe('Integration scenarios', () => {
    it('should handle complete verification flow', async () => {
      // 1. Generate and store code
      const code = generateCode();
      await storeCode(phoneHash, code);

      // 2. Verify code exists and is valid
      let hasValid = await hasValidCode(phoneHash);
      expect(hasValid).toBe(true);

      // 3. Verify with correct code
      let result = await verifyCode(phoneHash, code);
      expect(result.valid).toBe(true);

      // 4. Mark as used
      await markCodeUsed(phoneHash);

      // 5. Try to verify again (should fail as used)
      result = await verifyCode(phoneHash, code);
      expect(result.valid).toBe(false);
      expect(result.reason).toBe('used');

      // 6. Should no longer have valid code
      hasValid = await hasValidCode(phoneHash);
      expect(hasValid).toBe(false);
    });

    it('should handle failed verification attempts flow', async () => {
      const code = '123456';
      await storeCode(phoneHash, code);

      // Make 4 failed attempts
      for (let i = 0; i < 4; i++) {
        const result = await verifyCode(phoneHash, '999999');
        expect(result.valid).toBe(false);
        expect(result.remainingAttempts).toBe(4 - i);
      }

      // Code should still be valid (not maxed out yet)
      let hasValid = await hasValidCode(phoneHash);
      expect(hasValid).toBe(true);

      // 5th failed attempt
      const result = await verifyCode(phoneHash, '999999');
      expect(result.valid).toBe(false);
      expect(result.remainingAttempts).toBe(0);

      // Code should no longer be valid
      hasValid = await hasValidCode(phoneHash);
      expect(hasValid).toBe(false);

      // Even correct code should fail after max attempts
      const finalResult = await verifyCode(phoneHash, code);
      expect(finalResult.valid).toBe(false);
      expect(finalResult.reason).toBe('too_many_attempts');
    });

    it('should handle code expiration flow', async () => {
      const { getRedis } = await import('~/lib/redis');
      const redis = getRedis();

      await storeCode(phoneHash, '123456');

      // Manually delete to simulate expiration
      const key = `sms:code:${phoneHash}`;
      await redis.del(key);

      // Should return expired
      const result = await verifyCode(phoneHash, '123456');
      expect(result.valid).toBe(false);
      expect(result.reason).toBe('expired');

      // Should not have valid code
      const hasValid = await hasValidCode(phoneHash);
      expect(hasValid).toBe(false);
    });
  });
});
