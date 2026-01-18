/**
 * Activity Coverage Checking
 * T12: Check and manage coverage records for date ranges
 */

import { db } from '~/server/db';
import type { CoverageCheckResult } from '~/temporal/interfaces';

/**
 * Activity: Check if a specific date is covered for a subscription
 */
export async function checkCoverage(input: {
  subscriptionId: string;
  date: string; // YYYY-MM-DD format
}): Promise<CoverageCheckResult> {
  const { subscriptionId, date: dateStr } = input;
  const date = new Date(`${dateStr}T00:00:00.000Z`);

  const coverage = await db.activityCoverage.findUnique({
    where: {
      subscriptionId_date: {
        subscriptionId,
        date,
      },
    },
  });

  if (!coverage) {
    return { isCovered: false, itemCount: 0 };
  }

  return {
    isCovered: true,
    itemCount: coverage.itemCount,
  };
}

/**
 * Activity: Update coverage record for a date
 */
export async function updateCoverage(input: {
  subscriptionId: string;
  date: string; // YYYY-MM-DD format
  itemCount: number;
}): Promise<void> {
  const { subscriptionId, date: dateStr, itemCount } = input;
  const date = new Date(`${dateStr}T00:00:00.000Z`);

  await db.activityCoverage.upsert({
    where: {
      subscriptionId_date: {
        subscriptionId,
        date,
      },
    },
    create: {
      subscriptionId,
      date,
      itemCount,
      checkedAt: new Date(),
    },
    update: {
      itemCount,
      checkedAt: new Date(),
    },
  });
}

/**
 * Get coverage status for a date range
 * Returns list of dates with their coverage status
 */
export interface DateCoverageStatus {
  date: string; // YYYY-MM-DD
  isCovered: boolean;
  itemCount: number;
}

export async function getCoverageForDateRange(input: {
  subscriptionId: string;
  startDate: string; // YYYY-MM-DD format
  endDate: string; // YYYY-MM-DD format
}): Promise<DateCoverageStatus[]> {
  const { subscriptionId, startDate, endDate } = input;

  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);

  // Get all coverage records in range
  const coverageRecords = await db.activityCoverage.findMany({
    where: {
      subscriptionId,
      date: {
        gte: start,
        lte: end,
      },
    },
    orderBy: {
      date: 'asc',
    },
  });

  // Build a map for quick lookup
  const coverageMap = new Map<string, number>();
  for (const record of coverageRecords) {
    const dateKey = record.date.toISOString().slice(0, 10);
    coverageMap.set(dateKey, record.itemCount);
  }

  // Generate all dates in range
  const results: DateCoverageStatus[] = [];
  const currentDate = new Date(start);

  while (currentDate <= end) {
    const dateKey = currentDate.toISOString().slice(0, 10);
    const itemCount = coverageMap.get(dateKey);

    results.push({
      date: dateKey,
      isCovered: itemCount !== undefined,
      itemCount: itemCount ?? 0,
    });

    currentDate.setDate(currentDate.getDate() + 1);
  }

  return results;
}

/**
 * Get missing dates (not covered) in a range
 */
export async function getMissingDates(input: {
  subscriptionId: string;
  startDate: string;
  endDate: string;
}): Promise<string[]> {
  const coverageStatus = await getCoverageForDateRange(input);
  return coverageStatus.filter((status) => !status.isCovered).map((status) => status.date);
}

/**
 * Get coverage summary for multiple subscriptions
 */
export interface CoverageSummary {
  subscriptionId: string;
  totalDays: number;
  coveredDays: number;
  missingDays: number;
  totalItems: number;
}

export async function getCoverageSummary(input: {
  subscriptionIds: string[];
  startDate: string;
  endDate: string;
}): Promise<CoverageSummary[]> {
  const { subscriptionIds, startDate, endDate } = input;

  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);

  // Calculate total days in range
  const totalDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

  const results: CoverageSummary[] = [];

  for (const subscriptionId of subscriptionIds) {
    const coverageRecords = await db.activityCoverage.findMany({
      where: {
        subscriptionId,
        date: {
          gte: start,
          lte: end,
        },
      },
    });

    const coveredDays = coverageRecords.length;
    const totalItems = coverageRecords.reduce((sum, r) => sum + r.itemCount, 0);

    results.push({
      subscriptionId,
      totalDays,
      coveredDays,
      missingDays: totalDays - coveredDays,
      totalItems,
    });
  }

  return results;
}
