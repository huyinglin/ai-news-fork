/**
 * Vitest Global Setup
 * Configures environment variables and global test utilities
 */

import { afterAll, beforeAll, vi } from 'vitest';

// Setup environment variables for tests
beforeAll(() => {
  // Phone crypto environment variables
  process.env.PHONE_ENCRYPTION_KEY =
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  process.env.PHONE_HASH_SALT = 'test-salt-for-hashing';

  // Redis environment variable
  process.env.REDIS_URL = 'redis://localhost:6379';
});

afterAll(() => {
  vi.clearAllMocks();
});
