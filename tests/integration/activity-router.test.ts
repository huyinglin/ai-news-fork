/**
 * Integration Tests for Activity Router
 * TQ02: Tests for tRPC activity endpoints
 *
 * Tests:
 * 1. getByDateRange: Unauthorized users cannot access others' data
 * 2. getByDateRange: Pagination works correctly
 * 3. fetchMissingData: Non-owner subscription returns FORBIDDEN
 * 4. fetchMissingData: Correctly starts Workflow
 */

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { TRPCError } from '@trpc/server';

// Mock environment variables FIRST to prevent validation errors
vi.mock('~/env.js', () => ({
  env: {
    DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
    NODE_ENV: 'test',
    NEXTAUTH_SECRET: 'test-secret',
    NEXTAUTH_URL: 'http://localhost:3000',
  },
}));

// Mock next-auth to avoid Next.js server import issues
vi.mock('next-auth', () => ({
  default: vi.fn(),
}));

vi.mock('~/server/auth', () => ({
  auth: vi.fn(),
}));

// Mock the database
vi.mock('~/server/db', () => ({
  db: {
    subscription: {
      findMany: vi.fn(),
    },
    activityItem: {
      findMany: vi.fn(),
    },
    activityCoverage: {
      findMany: vi.fn(),
    },
  },
}));

// Mock the Temporal client
vi.mock('~/server/temporal-client', () => ({
  getTemporalClient: vi.fn(),
  TASK_QUEUES: {
    NODE: 'node-queue',
    PYTHON: 'python-queue',
  },
}));

// Mock @temporalio/client WorkflowExecutionAlreadyStartedError
vi.mock('@temporalio/client', () => {
  class WorkflowExecutionAlreadyStartedError extends Error {
    constructor() {
      super('Workflow execution already started');
      this.name = 'WorkflowExecutionAlreadyStartedError';
    }
  }
  return {
    WorkflowExecutionAlreadyStartedError,
  };
});

// Mock rate limiting
vi.mock('~/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(),
}));

import { db } from '~/server/db';
import { getTemporalClient } from '~/server/temporal-client';
import { checkRateLimit } from '~/lib/rate-limit';
import { activityRouter } from '~/server/api/routers/activity';
import { WorkflowExecutionAlreadyStartedError } from '@temporalio/client';

// Create a test caller helper
function createTestContext(userId: string | null) {
  return {
    session: userId
      ? {
          user: { id: userId, email: 'test@example.com' },
          expires: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        }
      : null,
    db,
  };
}

describe('Activity Router Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getByDateRange', () => {
    it('should return empty results for users with no subscriptions', async () => {
      vi.mocked(db.subscription.findMany).mockResolvedValue([]);

      const ctx = createTestContext('user-123');

      // Create a mock procedure call
      const result = await activityRouter.createCaller(ctx as never).getByDateRange({
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-31'),
      });

      expect(result.items).toEqual([]);
      expect(result.nextCursor).toBeUndefined();
      expect(result.coverage).toEqual({
        covered: [],
        missing: [],
        pending: [],
      });
    });

    it('should only return activities for owned subscriptions', async () => {
      const userId = 'user-123';
      const ownedSubscription = {
        id: 'sub-owned',
        userId,
        repoOwner: 'owner',
        repoName: 'repo',
      };

      vi.mocked(db.subscription.findMany).mockResolvedValue([ownedSubscription]);
      vi.mocked(db.activityItem.findMany).mockResolvedValue([
        {
          id: 'activity-1',
          subscriptionId: 'sub-owned',
          type: 'COMMIT',
          externalId: 'sha123',
          title: 'Test commit',
          url: 'https://github.com/owner/repo/commit/sha123',
          author: 'testuser',
          authorAvatar: 'https://github.com/testuser.png',
          state: null,
          commentCount: 0,
          createdAt: new Date('2024-01-15'),
          updatedAt: new Date('2024-01-15'),
          fetchedAt: new Date(),
          deletedAt: null,
          metadata: null,
          subscription: {
            repoOwner: 'owner',
            repoName: 'repo',
          },
        },
      ]);
      vi.mocked(db.activityCoverage.findMany).mockResolvedValue([]);

      const ctx = createTestContext(userId);
      const result = await activityRouter.createCaller(ctx as never).getByDateRange({
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-31'),
      });

      expect(result.items).toHaveLength(1);
      expect(result.items[0]?.id).toBe('activity-1');

      // Verify subscription filter includes userId
      expect(db.subscription.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId,
          }),
        })
      );
    });

    it('should filter by subscriptionIds when provided', async () => {
      const userId = 'user-123';

      vi.mocked(db.subscription.findMany).mockResolvedValue([]);

      const ctx = createTestContext(userId);
      await activityRouter.createCaller(ctx as never).getByDateRange({
        subscriptionIds: ['clsubscription123456789012'],
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-31'),
      });

      // Verify subscription filter includes both id filter and userId
      expect(db.subscription.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: { in: ['clsubscription123456789012'] },
            userId,
          }),
        })
      );
    });

    it('should handle pagination correctly', async () => {
      const userId = 'user-123';
      const subscription = {
        id: 'sub-1',
        userId,
        repoOwner: 'owner',
        repoName: 'repo',
      };

      vi.mocked(db.subscription.findMany).mockResolvedValue([subscription]);

      // Create 3 activities when limit is 2, to test pagination
      const activities = [
        {
          id: 'activity-1',
          subscriptionId: 'sub-1',
          type: 'COMMIT',
          externalId: 'sha1',
          title: 'Commit 1',
          url: 'https://github.com/owner/repo/commit/sha1',
          author: 'user',
          authorAvatar: null,
          state: null,
          commentCount: 0,
          createdAt: new Date('2024-01-15'),
          updatedAt: new Date('2024-01-15'),
          fetchedAt: new Date(),
          deletedAt: null,
          metadata: null,
          subscription: { repoOwner: 'owner', repoName: 'repo' },
        },
        {
          id: 'activity-2',
          subscriptionId: 'sub-1',
          type: 'ISSUE',
          externalId: '123',
          title: 'Issue 1',
          url: 'https://github.com/owner/repo/issues/123',
          author: 'user',
          authorAvatar: null,
          state: 'OPEN',
          commentCount: 5,
          createdAt: new Date('2024-01-14'),
          updatedAt: new Date('2024-01-14'),
          fetchedAt: new Date(),
          deletedAt: null,
          metadata: null,
          subscription: { repoOwner: 'owner', repoName: 'repo' },
        },
        {
          id: 'activity-3',
          subscriptionId: 'sub-1',
          type: 'PULL_REQUEST',
          externalId: '456',
          title: 'PR 1',
          url: 'https://github.com/owner/repo/pull/456',
          author: 'user',
          authorAvatar: null,
          state: 'MERGED',
          commentCount: 2,
          createdAt: new Date('2024-01-13'),
          updatedAt: new Date('2024-01-13'),
          fetchedAt: new Date(),
          deletedAt: null,
          metadata: null,
          subscription: { repoOwner: 'owner', repoName: 'repo' },
        },
      ];

      vi.mocked(db.activityItem.findMany).mockResolvedValue(activities);
      vi.mocked(db.activityCoverage.findMany).mockResolvedValue([]);

      const ctx = createTestContext(userId);
      const result = await activityRouter.createCaller(ctx as never).getByDateRange({
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-31'),
        limit: 2,
      });

      // Should return 2 items and have a nextCursor
      expect(result.items).toHaveLength(2);
      expect(result.nextCursor).toBe('activity-3');
    });

    it('should correctly compute coverage', async () => {
      const userId = 'user-123';
      const subscription = {
        id: 'sub-1',
        userId,
        repoOwner: 'owner',
        repoName: 'repo',
      };

      vi.mocked(db.subscription.findMany).mockResolvedValue([subscription]);
      vi.mocked(db.activityItem.findMany).mockResolvedValue([]);
      vi.mocked(db.activityCoverage.findMany).mockResolvedValue([
        {
          id: 'cov-1',
          subscriptionId: 'sub-1',
          date: new Date('2024-01-15T00:00:00.000Z'),
          itemCount: 10,
          checkedAt: new Date(),
        },
        {
          id: 'cov-2',
          subscriptionId: 'sub-1',
          date: new Date('2024-01-17T00:00:00.000Z'),
          itemCount: 5,
          checkedAt: new Date(),
        },
      ]);

      const ctx = createTestContext(userId);
      const result = await activityRouter.createCaller(ctx as never).getByDateRange({
        startDate: new Date('2024-01-15'),
        endDate: new Date('2024-01-17'),
      });

      // Days 15 and 17 are covered, day 16 is missing
      expect(result.coverage.covered).toContain('2024-01-15');
      expect(result.coverage.covered).toContain('2024-01-17');
      expect(result.coverage.missing).toContain('2024-01-16');
    });
  });

  describe('fetchMissingData', () => {
    it('should return FORBIDDEN for non-owned subscriptions', async () => {
      const userId = 'user-123';

      // User owns sub-1 but not sub-2
      vi.mocked(db.subscription.findMany).mockResolvedValue([
        { id: 'sub-1', userId, repoOwner: 'owner', repoName: 'repo' },
      ]);

      vi.mocked(checkRateLimit).mockResolvedValue(undefined);

      const ctx = createTestContext(userId);

      await expect(
        activityRouter.createCaller(ctx as never).fetchMissingData({
          subscriptionIds: ['clsubscription123456789012', 'clsubscription234567890123'], // sub-2 not owned
          dates: ['2024-01-15'],
        })
      ).rejects.toThrow(TRPCError);
    });

    it('should start workflows for owned subscriptions', async () => {
      const userId = 'user-123';
      const subscription = {
        id: 'clsubscription123456789012',
        userId,
        repoOwner: 'owner',
        repoName: 'repo',
      };

      vi.mocked(db.subscription.findMany).mockResolvedValue([subscription]);
      vi.mocked(checkRateLimit).mockResolvedValue(undefined);

      const mockWorkflowStart = vi.fn().mockResolvedValue({});
      vi.mocked(getTemporalClient).mockResolvedValue({
        workflow: {
          start: mockWorkflowStart,
        },
      } as never);

      const ctx = createTestContext(userId);
      const result = await activityRouter.createCaller(ctx as never).fetchMissingData({
        subscriptionIds: ['clsubscription123456789012'],
        dates: ['2024-01-15', '2024-01-16'],
      });

      expect(result.total).toBe(2);
      expect(result.started).toBe(2);
      expect(mockWorkflowStart).toHaveBeenCalledTimes(2);

      // Verify workflow was called with correct parameters
      expect(mockWorkflowStart).toHaveBeenCalledWith(
        'fetchActivityByDateWorkflow',
        expect.objectContaining({
          taskQueue: 'node-queue',
          args: [
            expect.objectContaining({
              subscriptionId: 'clsubscription123456789012',
              repoOwner: 'owner',
              repoName: 'repo',
              date: '2024-01-15',
            }),
          ],
        })
      );
    });

    it('should handle already running workflows', async () => {
      const userId = 'user-123';
      const subscription = {
        id: 'clsubscription123456789012',
        userId,
        repoOwner: 'owner',
        repoName: 'repo',
      };

      vi.mocked(db.subscription.findMany).mockResolvedValue([subscription]);
      vi.mocked(checkRateLimit).mockResolvedValue(undefined);

      // Use the mocked error class from @temporalio/client
      vi.mocked(getTemporalClient).mockResolvedValue({
        workflow: {
          start: vi.fn().mockRejectedValue(new WorkflowExecutionAlreadyStartedError()),
        },
      } as never);

      const ctx = createTestContext(userId);
      const result = await activityRouter.createCaller(ctx as never).fetchMissingData({
        subscriptionIds: ['clsubscription123456789012'],
        dates: ['2024-01-15'],
      });

      expect(result.total).toBe(1);
      expect(result.alreadyRunning).toBe(1);
      expect(result.started).toBe(0);
    });

    it('should apply rate limiting', async () => {
      const userId = 'user-123';

      vi.mocked(checkRateLimit).mockRejectedValue(
        new TRPCError({
          code: 'TOO_MANY_REQUESTS',
          message: 'Rate limit exceeded',
        })
      );

      const ctx = createTestContext(userId);

      await expect(
        activityRouter.createCaller(ctx as never).fetchMissingData({
          subscriptionIds: ['clsubscription123456789012'],
          dates: ['2024-01-15'],
        })
      ).rejects.toThrow(TRPCError);

      expect(checkRateLimit).toHaveBeenCalledWith(userId, 'mutation');
    });
  });

  describe('getFetchStatus', () => {
    it('should return workflow statuses', async () => {
      const userId = 'user-123';

      const mockDescribe = vi.fn().mockResolvedValue({
        status: { name: 'COMPLETED' },
      });
      const mockResult = vi.fn().mockResolvedValue({ itemsCount: 42 });

      vi.mocked(getTemporalClient).mockResolvedValue({
        workflow: {
          getHandle: vi.fn().mockReturnValue({
            describe: mockDescribe,
            result: mockResult,
          }),
        },
      } as never);

      const ctx = createTestContext(userId);
      const result = await activityRouter.createCaller(ctx as never).getFetchStatus({
        workflowIds: ['fetch-activity:sub-1:2024-01-15'],
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        workflowId: 'fetch-activity:sub-1:2024-01-15',
        status: 'COMPLETED',
        result: { itemsCount: 42 },
        error: undefined,
      });
    });

    it('should handle NOT_FOUND workflows', async () => {
      const userId = 'user-123';

      vi.mocked(getTemporalClient).mockResolvedValue({
        workflow: {
          getHandle: vi.fn().mockReturnValue({
            describe: vi.fn().mockRejectedValue(new Error('not found')),
          }),
        },
      } as never);

      const ctx = createTestContext(userId);
      const result = await activityRouter.createCaller(ctx as never).getFetchStatus({
        workflowIds: ['nonexistent-workflow'],
      });

      expect(result).toHaveLength(1);
      expect(result[0]?.status).toBe('NOT_FOUND');
    });
  });

  describe('getCoverageSummary', () => {
    it('should return coverage summary for subscriptions', async () => {
      const userId = 'user-123';
      const subscription = {
        id: 'sub-1',
        userId,
        repoOwner: 'owner',
        repoName: 'repo',
      };

      vi.mocked(db.subscription.findMany).mockResolvedValue([subscription]);
      vi.mocked(db.activityCoverage.findMany).mockResolvedValue([
        { id: 'cov-1', subscriptionId: 'sub-1', date: new Date('2024-01-15'), itemCount: 10, checkedAt: new Date() },
        { id: 'cov-2', subscriptionId: 'sub-1', date: new Date('2024-01-16'), itemCount: 5, checkedAt: new Date() },
      ]);

      const ctx = createTestContext(userId);
      const result = await activityRouter.createCaller(ctx as never).getCoverageSummary({
        startDate: '2024-01-15',
        endDate: '2024-01-17',
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        subscriptionId: 'sub-1',
        repoOwner: 'owner',
        repoName: 'repo',
        totalDays: 3,
        coveredDays: 2,
        missingDays: 1,
        totalItems: 15,
      });
    });
  });
});
