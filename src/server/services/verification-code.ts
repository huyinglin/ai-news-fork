/**
 * Verification Code Service
 * T010: Generate, store, and verify SMS codes using Redis
 */

import { getRedis } from '~/lib/redis';
import { hashCode } from './phone-crypto';

// Constants
const CODE_PREFIX = 'sms:code:';
const CODE_TTL = 300; // 5 minutes
const CODE_LENGTH = 6;
const MAX_ATTEMPTS = 5;

export interface StoredCode {
  codeHash: string;
  attempts: number;
  used: boolean;
  createdAt: number;
}

/**
 * Generate a random 6-digit verification code
 */
export function generateCode(): string {
  // Generate cryptographically secure random number
  const min = 10 ** (CODE_LENGTH - 1);
  const max = 10 ** CODE_LENGTH - 1;

  // Use crypto for better randomness
  const randomBuffer = new Uint32Array(1);
  crypto.getRandomValues(randomBuffer);
  const randomNum = (randomBuffer[0]! % (max - min + 1)) + min;

  return randomNum.toString().padStart(CODE_LENGTH, '0');
}

/**
 * Store verification code in Redis
 */
export async function storeCode(phoneHash: string, code: string): Promise<void> {
  const redis = getRedis();
  const key = `${CODE_PREFIX}${phoneHash}`;

  // Hash the code before storing
  const codeHash = hashCode(code, phoneHash);

  await redis
    .multi()
    .hset(key, {
      code: codeHash,
      attempts: '0',
      used: 'false',
      createdAt: Date.now().toString(),
    })
    .expire(key, CODE_TTL)
    .exec();

  console.info('[VerificationCode] Code stored', {
    phoneHash: phoneHash.slice(0, 8) + '...',
    ttl: CODE_TTL,
  });
}

/**
 * Get stored code info (without the actual code hash for most operations)
 */
export async function getCode(phoneHash: string): Promise<StoredCode | null> {
  const redis = getRedis();
  const key = `${CODE_PREFIX}${phoneHash}`;

  const data = await redis.hgetall(key);

  if (!data.code) {
    return null;
  }

  return {
    codeHash: data.code,
    attempts: parseInt(data.attempts || '0', 10),
    used: data.used === 'true',
    createdAt: parseInt(data.createdAt || '0', 10),
  };
}

/**
 * Verify a code against the stored hash
 */
export async function verifyCode(
  phoneHash: string,
  inputCode: string
): Promise<{
  valid: boolean;
  reason?: 'expired' | 'used' | 'invalid' | 'too_many_attempts';
  remainingAttempts?: number;
}> {
  const stored = await getCode(phoneHash);

  if (!stored) {
    return { valid: false, reason: 'expired' };
  }

  if (stored.used) {
    return { valid: false, reason: 'used' };
  }

  if (stored.attempts >= MAX_ATTEMPTS) {
    return { valid: false, reason: 'too_many_attempts', remainingAttempts: 0 };
  }

  // Hash the input code and compare
  const inputHash = hashCode(inputCode, phoneHash);

  if (inputHash === stored.codeHash) {
    return { valid: true };
  }

  // Increment attempts on failure
  const newAttempts = await incrementAttempts(phoneHash);
  const remaining = MAX_ATTEMPTS - newAttempts;

  return {
    valid: false,
    reason: 'invalid',
    remainingAttempts: Math.max(0, remaining),
  };
}

/**
 * Mark code as used (after successful verification)
 */
export async function markCodeUsed(phoneHash: string): Promise<void> {
  const redis = getRedis();
  const key = `${CODE_PREFIX}${phoneHash}`;

  await redis.hset(key, 'used', 'true');

  console.info('[VerificationCode] Code marked as used', {
    phoneHash: phoneHash.slice(0, 8) + '...',
  });
}

/**
 * Increment verification attempts
 */
export async function incrementAttempts(phoneHash: string): Promise<number> {
  const redis = getRedis();
  const key = `${CODE_PREFIX}${phoneHash}`;

  const attempts = await redis.hincrby(key, 'attempts', 1);

  console.info('[VerificationCode] Attempt recorded', {
    phoneHash: phoneHash.slice(0, 8) + '...',
    attempts,
  });

  return attempts;
}

/**
 * Delete verification code
 */
export async function deleteCode(phoneHash: string): Promise<void> {
  const redis = getRedis();
  const key = `${CODE_PREFIX}${phoneHash}`;

  await redis.del(key);
}

/**
 * Check if a code exists and is valid for use
 */
export async function hasValidCode(phoneHash: string): Promise<boolean> {
  const stored = await getCode(phoneHash);
  return stored !== null && !stored.used && stored.attempts < MAX_ATTEMPTS;
}

export default {
  generateCode,
  storeCode,
  getCode,
  verifyCode,
  markCodeUsed,
  incrementAttempts,
  deleteCode,
  hasValidCode,
};
