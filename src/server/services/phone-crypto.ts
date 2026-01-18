/**
 * Phone Number Crypto Utilities
 * T006: AES-256-GCM encryption, SHA-256 hashing, phone masking
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

/**
 * Get encryption key from environment (32 bytes = 256 bits)
 */
function getEncryptionKey(): Buffer {
  const key = process.env.PHONE_ENCRYPTION_KEY;
  if (!key || key.length !== 64) {
    throw new Error('PHONE_ENCRYPTION_KEY must be 64 hex characters (32 bytes)');
  }
  return Buffer.from(key, 'hex');
}

/**
 * Get hash salt from environment
 */
function getHashSalt(): string {
  const salt = process.env.PHONE_HASH_SALT;
  if (!salt) {
    throw new Error('PHONE_HASH_SALT environment variable is not set');
  }
  return salt;
}

/**
 * Encrypt phone number using AES-256-GCM
 * @returns Format: iv:tag:encrypted (hex encoded)
 */
export function encryptPhone(phone: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);

  const cipher = createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(phone, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const tag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted}`;
}

/**
 * Decrypt phone number from encrypted format
 */
export function decryptPhone(encryptedData: string): string {
  const key = getEncryptionKey();
  const parts = encryptedData.split(':');

  if (parts.length !== 3) {
    throw new Error('Invalid encrypted phone format');
  }

  const [ivHex, tagHex, encrypted] = parts;
  const iv = Buffer.from(ivHex!, 'hex');
  const tag = Buffer.from(tagHex!, 'hex');

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(encrypted!, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

/**
 * Hash phone number using SHA-256 with salt
 * Used for indexing and lookups
 */
export function hashPhone(phone: string): string {
  const salt = getHashSalt();
  return createHash('sha256').update(`${salt}:${phone}`).digest('hex');
}

/**
 * Hash verification code with phone hash as additional salt
 * Single-use codes should not be reversible
 */
export function hashCode(code: string, phoneHash: string): string {
  return createHash('sha256').update(`${phoneHash}:${code}`).digest('hex');
}

/**
 * Mask phone number for display (138****1234)
 */
export function maskPhone(phone: string): string {
  if (phone.length !== 11) {
    return phone;
  }
  return `${phone.slice(0, 3)}****${phone.slice(7)}`;
}

/**
 * Validate Chinese mainland phone number format
 * 11 digits, starts with 1, second digit is 3-9
 */
export function isValidPhone(phone: string): boolean {
  return /^1[3-9]\d{9}$/.test(phone);
}
