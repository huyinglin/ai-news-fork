/**
 * Unit tests for Activity Sanitization
 * Tests XSS protection and data validation
 */

import { describe, expect, it } from 'vitest';
import {
  filterAndSanitizeActivityItems,
  sanitizeActivityItems,
  validateActivityItem,
} from '~/workers/node/activities/sanitize';
import type { ActivityItemData } from '~/temporal/interfaces';

describe('sanitizeActivityItems', () => {
  const validActivity: ActivityItemData = {
    type: 'COMMIT',
    externalId: 'COMMIT:abc123',
    title: 'feat: add new feature',
    url: 'https://github.com/owner/repo/commit/abc123',
    author: 'johndoe',
    authorAvatar: 'https://avatars.githubusercontent.com/u/123',
    commentCount: 0,
    createdAt: new Date('2024-01-01T00:00:00Z'),
    updatedAt: new Date('2024-01-01T00:00:00Z'),
  };

  it('should sanitize XSS in title', async () => {
    const maliciousActivity: ActivityItemData = {
      ...validActivity,
      title: '<script>alert("xss")</script>Fix bug',
    };

    const result = await sanitizeActivityItems([maliciousActivity]);

    expect(result[0]?.title).not.toContain('<script>');
    expect(result[0]?.title).toContain('Fix bug');
  });

  it('should sanitize XSS in author', async () => {
    const maliciousActivity: ActivityItemData = {
      ...validActivity,
      author: '<img src=x onerror=alert(1)>hacker',
    };

    const result = await sanitizeActivityItems([maliciousActivity]);

    expect(result[0]?.author).not.toContain('<img');
    expect(result[0]?.author).not.toContain('onerror');
  });

  it('should sanitize non-GitHub URLs', async () => {
    const maliciousActivity: ActivityItemData = {
      ...validActivity,
      url: 'javascript:alert(1)',
    };

    const result = await sanitizeActivityItems([maliciousActivity]);

    expect(result[0]?.url).toBe('#');
  });

  it('should keep valid GitHub URLs', async () => {
    const result = await sanitizeActivityItems([validActivity]);

    expect(result[0]?.url).toBe('https://github.com/owner/repo/commit/abc123');
  });

  it('should sanitize non-GitHub avatar URLs', async () => {
    const maliciousActivity: ActivityItemData = {
      ...validActivity,
      authorAvatar: 'https://evil.com/image.png',
    };

    const result = await sanitizeActivityItems([maliciousActivity]);

    expect(result[0]?.authorAvatar).toBeUndefined();
  });

  it('should keep valid GitHub avatar URLs', async () => {
    const result = await sanitizeActivityItems([validActivity]);

    expect(result[0]?.authorAvatar).toBe('https://avatars.githubusercontent.com/u/123');
  });

  it('should sanitize XSS in metadata body', async () => {
    const maliciousActivity: ActivityItemData = {
      ...validActivity,
      metadata: {
        body: '<script>alert("xss")</script>Description',
        number: 123,
      },
    };

    const result = await sanitizeActivityItems([maliciousActivity]);

    expect(result[0]?.metadata?.body).not.toContain('<script>');
    expect(result[0]?.metadata?.body).toContain('Description');
    expect(result[0]?.metadata?.number).toBe(123);
  });

  it('should handle empty array', async () => {
    const result = await sanitizeActivityItems([]);

    expect(result).toEqual([]);
  });

  it('should preserve all valid fields', async () => {
    const result = await sanitizeActivityItems([validActivity]);

    expect(result[0]).toMatchObject({
      type: 'COMMIT',
      externalId: 'COMMIT:abc123',
      title: 'feat: add new feature',
      author: 'johndoe',
      commentCount: 0,
    });
  });
});

describe('validateActivityItem', () => {
  it('should validate a valid commit', () => {
    const valid = {
      type: 'COMMIT',
      externalId: 'COMMIT:abc123',
      title: 'feat: add feature',
      url: 'https://github.com/owner/repo/commit/abc123',
      author: 'johndoe',
      commentCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    expect(validateActivityItem(valid)).toBe(true);
  });

  it('should validate a valid issue', () => {
    const valid = {
      type: 'ISSUE',
      externalId: 'ISSUE:123',
      title: 'Bug report',
      url: 'https://github.com/owner/repo/issues/123',
      author: 'johndoe',
      state: 'OPEN',
      commentCount: 5,
      createdAt: '2024-01-01T00:00:00Z',
      updatedAt: '2024-01-01T00:00:00Z',
    };

    expect(validateActivityItem(valid)).toBe(true);
  });

  it('should validate a valid pull request', () => {
    const valid = {
      type: 'PULL_REQUEST',
      externalId: 'PULL_REQUEST:456',
      title: 'Add feature',
      url: 'https://github.com/owner/repo/pull/456',
      author: 'janedoe',
      state: 'MERGED',
      commentCount: 10,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    expect(validateActivityItem(valid)).toBe(true);
  });

  it('should reject invalid type', () => {
    const invalid = {
      type: 'INVALID',
      externalId: 'INVALID:123',
      title: 'Test',
      url: 'https://github.com/test',
      author: 'test',
      commentCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    expect(validateActivityItem(invalid)).toBe(false);
  });

  it('should reject missing required fields', () => {
    expect(validateActivityItem(null)).toBe(false);
    expect(validateActivityItem(undefined)).toBe(false);
    expect(validateActivityItem({})).toBe(false);
    expect(validateActivityItem({ type: 'COMMIT' })).toBe(false);
  });

  it('should reject invalid state', () => {
    const invalid = {
      type: 'ISSUE',
      externalId: 'ISSUE:123',
      title: 'Test',
      url: 'https://github.com/test',
      author: 'test',
      state: 'INVALID_STATE',
      commentCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    expect(validateActivityItem(invalid)).toBe(false);
  });
});

describe('filterAndSanitizeActivityItems', () => {
  it('should filter out invalid items and sanitize valid ones', () => {
    const items = [
      {
        type: 'COMMIT',
        externalId: 'COMMIT:abc123',
        title: '<script>alert("xss")</script>Valid commit',
        url: 'https://github.com/owner/repo/commit/abc123',
        author: 'johndoe',
        commentCount: 0,
        createdAt: '2024-01-01T00:00:00Z',
        updatedAt: '2024-01-01T00:00:00Z',
      },
      {
        type: 'INVALID', // Invalid type
        externalId: 'INVALID:123',
        title: 'Should be filtered',
        url: 'https://example.com',
        author: 'test',
        commentCount: 0,
        createdAt: '2024-01-01T00:00:00Z',
        updatedAt: '2024-01-01T00:00:00Z',
      },
      null, // Invalid item
      {
        type: 'ISSUE',
        externalId: 'ISSUE:456',
        title: 'Valid issue',
        url: 'https://github.com/owner/repo/issues/456',
        author: 'janedoe',
        commentCount: 2,
        createdAt: '2024-01-02T00:00:00Z',
        updatedAt: '2024-01-02T00:00:00Z',
      },
    ];

    const result = filterAndSanitizeActivityItems(items);

    expect(result).toHaveLength(2);
    expect(result[0]?.type).toBe('COMMIT');
    expect(result[0]?.title).not.toContain('<script>');
    expect(result[1]?.type).toBe('ISSUE');
  });

  it('should convert date strings to Date objects', () => {
    const items = [
      {
        type: 'COMMIT',
        externalId: 'COMMIT:abc123',
        title: 'Test',
        url: 'https://github.com/owner/repo/commit/abc123',
        author: 'johndoe',
        commentCount: 0,
        createdAt: '2024-01-01T00:00:00Z',
        updatedAt: '2024-01-02T00:00:00Z',
      },
    ];

    const result = filterAndSanitizeActivityItems(items);

    expect(result[0]?.createdAt).toBeInstanceOf(Date);
    expect(result[0]?.updatedAt).toBeInstanceOf(Date);
  });
});
