/**
 * Unit tests for Activity Coverage
 * Tests coverage checking and date range utilities
 */

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

// Mock the database
vi.mock('~/server/db', () => ({
  db: {
    activityCoverage: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
  },
}));

import { db } from '~/server/db';
import { checkCoverage, getCoverageForDateRange, getMissingDates } from '~/workers/node/activities/coverage';

describe('Activity Coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('checkCoverage', () => {
    it('should return false when date is not covered', async () => {
      vi.mocked(db.activityCoverage.findUnique).mockResolvedValue(null);

      const result = await checkCoverage({
        subscriptionId: 'sub-123',
        date: '2024-01-15',
      });

      expect(result).toEqual({
        isCovered: false,
        itemCount: 0,
      });

      expect(db.activityCoverage.findUnique).toHaveBeenCalledWith({
        where: {
          subscriptionId_date: {
            subscriptionId: 'sub-123',
            date: new Date('2024-01-15T00:00:00.000Z'),
          },
        },
      });
    });

    it('should return true with item count when date is covered', async () => {
      vi.mocked(db.activityCoverage.findUnique).mockResolvedValue({
        id: 'cov-1',
        subscriptionId: 'sub-123',
        date: new Date('2024-01-15'),
        itemCount: 42,
        checkedAt: new Date(),
      });

      const result = await checkCoverage({
        subscriptionId: 'sub-123',
        date: '2024-01-15',
      });

      expect(result).toEqual({
        isCovered: true,
        itemCount: 42,
      });
    });
  });

  describe('getCoverageForDateRange', () => {
    it('should return coverage status for all dates in range', async () => {
      vi.mocked(db.activityCoverage.findMany).mockResolvedValue([
        {
          id: 'cov-1',
          subscriptionId: 'sub-123',
          date: new Date('2024-01-15T00:00:00.000Z'),
          itemCount: 10,
          checkedAt: new Date(),
        },
        {
          id: 'cov-2',
          subscriptionId: 'sub-123',
          date: new Date('2024-01-17T00:00:00.000Z'),
          itemCount: 5,
          checkedAt: new Date(),
        },
      ]);

      const result = await getCoverageForDateRange({
        subscriptionId: 'sub-123',
        startDate: '2024-01-15',
        endDate: '2024-01-17',
      });

      expect(result).toHaveLength(3);
      expect(result[0]).toEqual({
        date: '2024-01-15',
        isCovered: true,
        itemCount: 10,
      });
      expect(result[1]).toEqual({
        date: '2024-01-16',
        isCovered: false,
        itemCount: 0,
      });
      expect(result[2]).toEqual({
        date: '2024-01-17',
        isCovered: true,
        itemCount: 5,
      });
    });

    it('should handle single day range', async () => {
      vi.mocked(db.activityCoverage.findMany).mockResolvedValue([]);

      const result = await getCoverageForDateRange({
        subscriptionId: 'sub-123',
        startDate: '2024-01-15',
        endDate: '2024-01-15',
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        date: '2024-01-15',
        isCovered: false,
        itemCount: 0,
      });
    });

    it('should handle all dates covered', async () => {
      vi.mocked(db.activityCoverage.findMany).mockResolvedValue([
        {
          id: 'cov-1',
          subscriptionId: 'sub-123',
          date: new Date('2024-01-15T00:00:00.000Z'),
          itemCount: 10,
          checkedAt: new Date(),
        },
        {
          id: 'cov-2',
          subscriptionId: 'sub-123',
          date: new Date('2024-01-16T00:00:00.000Z'),
          itemCount: 15,
          checkedAt: new Date(),
        },
      ]);

      const result = await getCoverageForDateRange({
        subscriptionId: 'sub-123',
        startDate: '2024-01-15',
        endDate: '2024-01-16',
      });

      expect(result.every((r) => r.isCovered)).toBe(true);
    });
  });

  describe('getMissingDates', () => {
    it('should return only missing dates', async () => {
      vi.mocked(db.activityCoverage.findMany).mockResolvedValue([
        {
          id: 'cov-1',
          subscriptionId: 'sub-123',
          date: new Date('2024-01-15T00:00:00.000Z'),
          itemCount: 10,
          checkedAt: new Date(),
        },
      ]);

      const result = await getMissingDates({
        subscriptionId: 'sub-123',
        startDate: '2024-01-15',
        endDate: '2024-01-17',
      });

      expect(result).toEqual(['2024-01-16', '2024-01-17']);
    });

    it('should return empty array when all dates covered', async () => {
      vi.mocked(db.activityCoverage.findMany).mockResolvedValue([
        {
          id: 'cov-1',
          subscriptionId: 'sub-123',
          date: new Date('2024-01-15T00:00:00.000Z'),
          itemCount: 10,
          checkedAt: new Date(),
        },
        {
          id: 'cov-2',
          subscriptionId: 'sub-123',
          date: new Date('2024-01-16T00:00:00.000Z'),
          itemCount: 5,
          checkedAt: new Date(),
        },
      ]);

      const result = await getMissingDates({
        subscriptionId: 'sub-123',
        startDate: '2024-01-15',
        endDate: '2024-01-16',
      });

      expect(result).toEqual([]);
    });

    it('should return all dates when none covered', async () => {
      vi.mocked(db.activityCoverage.findMany).mockResolvedValue([]);

      const result = await getMissingDates({
        subscriptionId: 'sub-123',
        startDate: '2024-01-15',
        endDate: '2024-01-17',
      });

      expect(result).toEqual(['2024-01-15', '2024-01-16', '2024-01-17']);
    });
  });
});

describe('Date Range Utilities', () => {
  it('should handle date boundary correctly', () => {
    // Test that dates are parsed as UTC
    const dateStr = '2024-01-15';
    const date = new Date(`${dateStr}T00:00:00.000Z`);

    expect(date.toISOString()).toBe('2024-01-15T00:00:00.000Z');
    expect(date.getUTCFullYear()).toBe(2024);
    expect(date.getUTCMonth()).toBe(0); // January
    expect(date.getUTCDate()).toBe(15);
  });

  it('should generate correct date sequence', () => {
    const start = new Date('2024-01-01T00:00:00.000Z');
    const end = new Date('2024-01-05T00:00:00.000Z');
    const dates: string[] = [];

    const current = new Date(start);
    while (current <= end) {
      dates.push(current.toISOString().slice(0, 10));
      current.setDate(current.getDate() + 1);
    }

    expect(dates).toEqual(['2024-01-01', '2024-01-02', '2024-01-03', '2024-01-04', '2024-01-05']);
  });
});
