/**
 * Unit Tests for Phone Crypto Service
 * Tests encryption, decryption, hashing, masking, and validation
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  decryptPhone,
  encryptPhone,
  hashCode,
  hashPhone,
  isValidPhone,
  maskPhone,
} from '../phone-crypto';

describe('phone-crypto', () => {
  // Store original env values
  const originalEncryptionKey = process.env.PHONE_ENCRYPTION_KEY;
  const originalHashSalt = process.env.PHONE_HASH_SALT;

  beforeEach(() => {
    // Set test environment variables
    // 64 hex characters = 32 bytes for AES-256
    process.env.PHONE_ENCRYPTION_KEY =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    process.env.PHONE_HASH_SALT = 'test-salt-for-phone-hashing';
  });

  afterEach(() => {
    // Restore original env values
    if (originalEncryptionKey !== undefined) {
      process.env.PHONE_ENCRYPTION_KEY = originalEncryptionKey;
    } else {
      delete process.env.PHONE_ENCRYPTION_KEY;
    }
    if (originalHashSalt !== undefined) {
      process.env.PHONE_HASH_SALT = originalHashSalt;
    } else {
      delete process.env.PHONE_HASH_SALT;
    }
  });

  describe('encryptPhone / decryptPhone', () => {
    it('should encrypt and decrypt phone number correctly', () => {
      const phone = '13800138000';
      const encrypted = encryptPhone(phone);

      // Encrypted format should be iv:tag:encrypted
      expect(encrypted).not.toBe(phone);
      expect(encrypted).toContain(':');
      expect(encrypted.split(':').length).toBe(3);

      const decrypted = decryptPhone(encrypted);
      expect(decrypted).toBe(phone);
    });

    it('should produce different ciphertext for same plaintext (random IV)', () => {
      const phone = '13800138000';
      const encrypted1 = encryptPhone(phone);
      const encrypted2 = encryptPhone(phone);

      // Different IVs should produce different ciphertexts
      expect(encrypted1).not.toBe(encrypted2);

      // But both should decrypt to the same value
      expect(decryptPhone(encrypted1)).toBe(phone);
      expect(decryptPhone(encrypted2)).toBe(phone);
    });

    it('should handle different phone numbers correctly', () => {
      const phones = ['13800138000', '15912345678', '18888888888'];

      phones.forEach((phone) => {
        const encrypted = encryptPhone(phone);
        const decrypted = decryptPhone(encrypted);
        expect(decrypted).toBe(phone);
      });
    });

    it('should throw error for invalid encrypted format', () => {
      expect(() => decryptPhone('invalid-format')).toThrow('Invalid encrypted phone format');
      expect(() => decryptPhone('only:two')).toThrow('Invalid encrypted phone format');
    });

    it('should throw error for corrupted encrypted data', () => {
      const phone = '13800138000';
      const encrypted = encryptPhone(phone);
      const corrupted = encrypted.replace(/[0-9a-f]/, 'x');

      expect(() => decryptPhone(corrupted)).toThrow();
    });
  });

  describe('hashPhone', () => {
    it('should produce consistent hash for same phone', () => {
      const phone = '13800138000';
      const hash1 = hashPhone(phone);
      const hash2 = hashPhone(phone);

      expect(hash1).toBe(hash2);
      expect(hash1).toBeTruthy();
      expect(hash1.length).toBe(64); // SHA-256 produces 64 hex characters
    });

    it('should produce different hash for different phones', () => {
      const hash1 = hashPhone('13800138000');
      const hash2 = hashPhone('13900139000');

      expect(hash1).not.toBe(hash2);
    });

    it('should produce deterministic hashes', () => {
      const phone = '15912345678';
      const hashes = Array.from({ length: 10 }, () => hashPhone(phone));

      // All hashes should be identical
      const firstHash = hashes[0];
      hashes.forEach((hash) => {
        expect(hash).toBe(firstHash);
      });
    });

    it('should handle edge cases', () => {
      expect(hashPhone('10000000000')).toBeTruthy();
      expect(hashPhone('19999999999')).toBeTruthy();
    });
  });

  describe('hashCode', () => {
    it('should produce consistent hash for same code and phoneHash', () => {
      const phoneHash = hashPhone('13800138000');
      const hash1 = hashCode('123456', phoneHash);
      const hash2 = hashCode('123456', phoneHash);

      expect(hash1).toBe(hash2);
      expect(hash1).toBeTruthy();
      expect(hash1.length).toBe(64); // SHA-256 produces 64 hex characters
    });

    it('should produce different hash for different codes', () => {
      const phoneHash = hashPhone('13800138000');
      const hash1 = hashCode('123456', phoneHash);
      const hash2 = hashCode('654321', phoneHash);

      expect(hash1).not.toBe(hash2);
    });

    it('should produce different hash for same code with different phoneHash', () => {
      const phoneHash1 = hashPhone('13800138000');
      const phoneHash2 = hashPhone('13900139000');
      const code = '123456';

      const hash1 = hashCode(code, phoneHash1);
      const hash2 = hashCode(code, phoneHash2);

      expect(hash1).not.toBe(hash2);
    });

    it('should be deterministic', () => {
      const phoneHash = hashPhone('15912345678');
      const code = '654321';

      const hashes = Array.from({ length: 5 }, () => hashCode(code, phoneHash));
      const firstHash = hashes[0];
      hashes.forEach((hash) => {
        expect(hash).toBe(firstHash);
      });
    });
  });

  describe('maskPhone', () => {
    it('should mask middle digits correctly', () => {
      expect(maskPhone('13800138000')).toBe('138****8000');
      expect(maskPhone('15912345678')).toBe('159****5678');
      expect(maskPhone('18888888888')).toBe('188****8888');
    });

    it('should return original phone if length is not 11', () => {
      expect(maskPhone('1380013800')).toBe('1380013800'); // 10 digits
      expect(maskPhone('138001380001')).toBe('138001380001'); // 12 digits
      expect(maskPhone('123')).toBe('123'); // Short
    });

    it('should handle edge cases', () => {
      expect(maskPhone('10000000000')).toBe('100****0000');
      expect(maskPhone('19999999999')).toBe('199****9999');
    });

    it('should preserve first 3 and last 4 digits', () => {
      const phone = '13812345678';
      const masked = maskPhone(phone);

      expect(masked.slice(0, 3)).toBe(phone.slice(0, 3));
      expect(masked.slice(-4)).toBe(phone.slice(-4));
      expect(masked).toContain('****');
    });
  });

  describe('isValidPhone', () => {
    it('should validate correct phone numbers', () => {
      const validPhones = [
        '13800138000',
        '15912345678',
        '18888888888',
        '13000000000',
        '19999999999',
        '14712345678',
        '16612345678',
        '17712345678',
      ];

      validPhones.forEach((phone) => {
        expect(isValidPhone(phone)).toBe(true);
      });
    });

    it('should reject invalid phone numbers - wrong length', () => {
      expect(isValidPhone('1380013800')).toBe(false); // 10 digits
      expect(isValidPhone('138001380001')).toBe(false); // 12 digits
      expect(isValidPhone('138')).toBe(false); // Too short
    });

    it('should reject invalid phone numbers - wrong starting digits', () => {
      expect(isValidPhone('12800138000')).toBe(false); // starts with 12
      expect(isValidPhone('23800138000')).toBe(false); // doesn't start with 1
      expect(isValidPhone('01380138000')).toBe(false); // starts with 0
    });

    it('should reject invalid phone numbers - contains non-digits', () => {
      expect(isValidPhone('1380013800a')).toBe(false); // contains letter
      expect(isValidPhone('138-0013-8000')).toBe(false); // contains dash
      expect(isValidPhone('138 0013 8000')).toBe(false); // contains space
      expect(isValidPhone('138.0013.8000')).toBe(false); // contains dot
    });

    it('should reject phone numbers with second digit 0, 1, or 2', () => {
      expect(isValidPhone('10800138000')).toBe(false); // second digit is 0
      expect(isValidPhone('11800138000')).toBe(false); // second digit is 1
      expect(isValidPhone('12800138000')).toBe(false); // second digit is 2
    });

    it('should accept phone numbers with second digit 3-9', () => {
      for (let i = 3; i <= 9; i++) {
        const phone = `1${i}800138000`;
        expect(isValidPhone(phone)).toBe(true);
      }
    });

    it('should reject empty or null-like values', () => {
      expect(isValidPhone('')).toBe(false);
      expect(isValidPhone('   ')).toBe(false);
    });
  });
});
