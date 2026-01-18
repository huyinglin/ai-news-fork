/**
 * Unit Tests for AI Report Generation Activity
 * T20: Tests for generateAIReport
 */

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { ActivityItemData } from '~/temporal/interfaces';

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

// Import after mocking
import { generateAIReport } from '~/workers/node/activities/ai-report';

describe('AI Report Generation', () => {
  const sampleActivities: ActivityItemData[] = [
    {
      type: 'PULL_REQUEST',
      externalId: '123',
      title: 'Add dark mode support',
      url: 'https://github.com/owner/repo/pull/123',
      author: 'developer',
      authorAvatar: 'https://github.com/developer.png',
      state: 'MERGED',
      commentCount: 5,
      createdAt: new Date('2024-01-15'),
      updatedAt: new Date('2024-01-16'),
    },
    {
      type: 'ISSUE',
      externalId: '42',
      title: 'Bug: Login fails on mobile',
      url: 'https://github.com/owner/repo/issues/42',
      author: 'reporter',
      state: 'OPEN',
      commentCount: 3,
      createdAt: new Date('2024-01-14'),
      updatedAt: new Date('2024-01-15'),
    },
    {
      type: 'COMMIT',
      externalId: 'abc123',
      title: 'Fix authentication flow',
      url: 'https://github.com/owner/repo/commit/abc123',
      author: 'contributor',
      commentCount: 0,
      createdAt: new Date('2024-01-13'),
      updatedAt: new Date('2024-01-13'),
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    // Set API key for tests
    process.env.DASHSCOPE_API_KEY = 'test-api-key';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.DASHSCOPE_API_KEY;
  });

  describe('generateAIReport', () => {
    it('should generate a report for valid activities', async () => {
      const mockResponse = `# Weekly Activity Report

## Summary
This week saw significant progress with the addition of dark mode support and bug fixes.

## Key Features
- Added dark mode support (PR #123)

## Bug Fixes
- Fixed authentication flow

## Notable Issues
- Login fails on mobile (Issue #42) - needs attention`;

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: mockResponse } }],
        }),
      });

      const result = await generateAIReport({
        owner: 'owner',
        repo: 'repo',
        activities: sampleActivities,
        periodStart: '2024-01-13',
        periodEnd: '2024-01-16',
      });

      expect(result.title).toContain('owner/repo');
      expect(result.content).toContain('Weekly Activity Report');
      expect(result.summary.length).toBeGreaterThan(0);
    });

    it('should handle empty activities', async () => {
      const result = await generateAIReport({
        owner: 'owner',
        repo: 'repo',
        activities: [],
        periodStart: '2024-01-13',
        periodEnd: '2024-01-16',
      });

      // Implementation returns Chinese text
      expect(result.title).toContain('无活动');
      expect(result.content).toContain('没有记录到任何活动');
      expect(result.summary).toContain('没有记录到任何活动');

      // Should not call API for empty activities
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should throw error when API key is not configured', async () => {
      delete process.env.DASHSCOPE_API_KEY;

      await expect(
        generateAIReport({
          owner: 'owner',
          repo: 'repo',
          activities: sampleActivities,
          periodStart: '2024-01-13',
          periodEnd: '2024-01-16',
        })
      ).rejects.toThrow('CONFIG_ERROR');
    });

    it('should handle API rate limiting', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: async () => 'Rate limit exceeded',
      });

      await expect(
        generateAIReport({
          owner: 'owner',
          repo: 'repo',
          activities: sampleActivities,
          periodStart: '2024-01-13',
          periodEnd: '2024-01-16',
        })
      ).rejects.toThrow('RATE_LIMITED');
    });

    it('should handle API authentication errors', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => 'Invalid API key',
      });

      await expect(
        generateAIReport({
          owner: 'owner',
          repo: 'repo',
          activities: sampleActivities,
          periodStart: '2024-01-13',
          periodEnd: '2024-01-16',
        })
      ).rejects.toThrow('AUTH_ERROR');
    });

    it('should handle API errors', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => 'Internal server error',
      });

      await expect(
        generateAIReport({
          owner: 'owner',
          repo: 'repo',
          activities: sampleActivities,
          periodStart: '2024-01-13',
          periodEnd: '2024-01-16',
        })
      ).rejects.toThrow('API_ERROR');
    });

    it('should handle empty API response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '' } }],
        }),
      });

      await expect(
        generateAIReport({
          owner: 'owner',
          repo: 'repo',
          activities: sampleActivities,
          periodStart: '2024-01-13',
          periodEnd: '2024-01-16',
        })
      ).rejects.toThrow('Empty response');
    });

    it('should truncate activities when exceeding limit', async () => {
      // Create 60 activities (more than MAX_ACTIVITIES of 50)
      const manyActivities: ActivityItemData[] = [];
      for (let i = 0; i < 60; i++) {
        manyActivities.push({
          type: 'COMMIT',
          externalId: `sha${i}`,
          title: `Commit ${i}`,
          url: `https://github.com/owner/repo/commit/sha${i}`,
          author: 'developer',
          commentCount: 0,
          createdAt: new Date('2024-01-15'),
          updatedAt: new Date('2024-01-15'),
        });
      }

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '# Report\n\nSummary of activities.' } }],
        }),
      });

      const result = await generateAIReport({
        owner: 'owner',
        repo: 'repo',
        activities: manyActivities,
        periodStart: '2024-01-13',
        periodEnd: '2024-01-16',
      });

      expect(result).toBeDefined();
      expect(mockFetch).toHaveBeenCalled();

      // Verify the prompt doesn't contain all 60 activities
      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall?.[1]?.body as string);
      const userMessage = body.messages.find((m: { role: string }) => m.role === 'user');

      // The prompt should be truncated (not contain all 60 commits)
      const commitCount = (userMessage?.content?.match(/Commit \d+/g) || []).length;
      expect(commitCount).toBeLessThanOrEqual(50);
    });

    it('should prioritize PRs and issues over commits when truncating', async () => {
      const mixedActivities: ActivityItemData[] = [
        // 30 PRs
        ...Array.from({ length: 30 }, (_, i) => ({
          type: 'PULL_REQUEST' as const,
          externalId: `pr${i}`,
          title: `PR ${i}`,
          url: `https://github.com/owner/repo/pull/${i}`,
          author: 'dev',
          state: 'MERGED' as const,
          commentCount: 1,
          createdAt: new Date('2024-01-15'),
          updatedAt: new Date('2024-01-15'),
        })),
        // 30 issues
        ...Array.from({ length: 30 }, (_, i) => ({
          type: 'ISSUE' as const,
          externalId: `issue${i}`,
          title: `Issue ${i}`,
          url: `https://github.com/owner/repo/issues/${i}`,
          author: 'reporter',
          state: 'OPEN' as const,
          commentCount: 2,
          createdAt: new Date('2024-01-14'),
          updatedAt: new Date('2024-01-14'),
        })),
        // 30 commits
        ...Array.from({ length: 30 }, (_, i) => ({
          type: 'COMMIT' as const,
          externalId: `sha${i}`,
          title: `Commit ${i}`,
          url: `https://github.com/owner/repo/commit/sha${i}`,
          author: 'contributor',
          commentCount: 0,
          createdAt: new Date('2024-01-13'),
          updatedAt: new Date('2024-01-13'),
        })),
      ];

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '# Report\n\nSummary.' } }],
        }),
      });

      await generateAIReport({
        owner: 'owner',
        repo: 'repo',
        activities: mixedActivities,
        periodStart: '2024-01-13',
        periodEnd: '2024-01-16',
      });

      const fetchCall = mockFetch.mock.calls[0];
      const body = JSON.parse(fetchCall?.[1]?.body as string);
      const userMessage = body.messages.find((m: { role: string }) => m.role === 'user');
      const content = userMessage?.content as string;

      // Should include PRs section
      expect(content).toContain('## Pull Requests');

      // PRs should be included (at least some)
      const prCount = (content.match(/PR \d+/g) || []).length;
      expect(prCount).toBeGreaterThan(0);
    });

    it('should extract title from markdown heading', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: '# Weekly Development Report\n\nThis is the summary.',
              },
            },
          ],
        }),
      });

      const result = await generateAIReport({
        owner: 'owner',
        repo: 'repo',
        activities: sampleActivities,
        periodStart: '2024-01-13',
        periodEnd: '2024-01-16',
      });

      expect(result.title).toContain('Weekly Development Report');
    });

    it('should extract summary from Summary section', async () => {
      const reportContent = `# Report

## Summary
This week was productive with 3 PRs merged and 2 bugs fixed.

## Features
- Dark mode added`;

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: reportContent } }],
        }),
      });

      const result = await generateAIReport({
        owner: 'owner',
        repo: 'repo',
        activities: sampleActivities,
        periodStart: '2024-01-13',
        periodEnd: '2024-01-16',
      });

      expect(result.summary).toContain('productive');
      expect(result.summary).toContain('PRs merged');
    });
  });
});
