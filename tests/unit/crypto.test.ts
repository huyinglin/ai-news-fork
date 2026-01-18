/**
 * Unit tests for Token Encryption
 * Tests AES-256-GCM encryption/decryption
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decryptToken, encryptToken, generateEncryptionKey } from '~/lib/crypto';

describe('Token Encryption', () => {
  const TEST_KEY = 'a'.repeat(64); // Valid 256-bit hex key

  beforeEach(() => {
    vi.stubEnv('ENCRYPTION_KEY', TEST_KEY);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('encryptToken', () => {
    it('should encrypt a token successfully', () => {
      const plaintext = 'ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
      const encrypted = encryptToken(plaintext);

      expect(encrypted).toBeDefined();
      expect(encrypted).not.toBe(plaintext);
      expect(encrypted.split(':').length).toBe(3); // iv:authTag:encrypted
    });

    it('should produce different ciphertexts for same plaintext (random IV)', () => {
      const plaintext = 'test-token-123';
      const encrypted1 = encryptToken(plaintext);
      const encrypted2 = encryptToken(plaintext);

      expect(encrypted1).not.toBe(encrypted2);
    });

    it('should throw error when ENCRYPTION_KEY is not set', () => {
      vi.stubEnv('ENCRYPTION_KEY', '');

      expect(() => encryptToken('test')).toThrow('ENCRYPTION_KEY environment variable is not set');
    });

    it('should throw error when ENCRYPTION_KEY is invalid', () => {
      vi.stubEnv('ENCRYPTION_KEY', 'invalid-key');

      expect(() => encryptToken('test')).toThrow(
        'ENCRYPTION_KEY must be 64 hex characters (256-bit)'
      );
    });
  });

  describe('decryptToken', () => {
    it('should decrypt an encrypted token correctly', () => {
      const plaintext = 'ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
      const encrypted = encryptToken(plaintext);
      const decrypted = decryptToken(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it('should handle various token formats', () => {
      const tokens = [
        'simple-token',
        'token-with-special-chars!@#$%^&*()',
        'very-long-token-'.repeat(100),
        '日本語トークン',
        '🔐🔑🗝️',
      ];

      for (const token of tokens) {
        const encrypted = encryptToken(token);
        const decrypted = decryptToken(encrypted);
        expect(decrypted).toBe(token);
      }
    });

    it('should throw error for invalid ciphertext format', () => {
      expect(() => decryptToken('invalid')).toThrow('Invalid ciphertext format');
      expect(() => decryptToken('only:two')).toThrow('Invalid ciphertext format');
    });

    it('should throw error for empty components', () => {
      expect(() => decryptToken('::encrypted')).toThrow('Invalid ciphertext format: missing components');
    });

    it('should throw error for tampered data', () => {
      const plaintext = 'test-token';
      const encrypted = encryptToken(plaintext);

      // Tamper with the encrypted data
      const parts = encrypted.split(':');
      parts[2] = Buffer.from('tampered-data').toString('base64');
      const tampered = parts.join(':');

      expect(() => decryptToken(tampered)).toThrow('Decryption failed');
    });

    it('should throw error for wrong key', () => {
      const plaintext = 'test-token';
      const encrypted = encryptToken(plaintext);

      // Change the key
      vi.stubEnv('ENCRYPTION_KEY', 'b'.repeat(64));

      expect(() => decryptToken(encrypted)).toThrow('Decryption failed');
    });
  });

  describe('generateEncryptionKey', () => {
    it('should generate a valid 64-character hex key', () => {
      const key = generateEncryptionKey();

      expect(key).toHaveLength(64);
      expect(/^[a-f0-9]{64}$/.test(key)).toBe(true);
    });

    it('should generate unique keys', () => {
      const keys = new Set<string>();

      for (let i = 0; i < 100; i++) {
        keys.add(generateEncryptionKey());
      }

      expect(keys.size).toBe(100);
    });

    it('should generate keys usable for encryption', () => {
      const newKey = generateEncryptionKey();
      vi.stubEnv('ENCRYPTION_KEY', newKey);

      const plaintext = 'test-with-generated-key';
      const encrypted = encryptToken(plaintext);
      const decrypted = decryptToken(encrypted);

      expect(decrypted).toBe(plaintext);
    });
  });
});
