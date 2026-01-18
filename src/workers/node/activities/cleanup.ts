/**
 * Data Cleanup Activities
 * T24: Clean up old activity data to manage storage
 */

import { db } from '~/server/db';

/**
 * Input for cleaning up activity items
 */
export interface CleanupActivityBatchInput {
  retentionDays: number;
  batchSize: number;
}

/**
 * Output from cleaning up activity items
 */
export interface CleanupActivityBatchOutput {
  deleted: number;
  hasMore: boolean;
}

/**
 * Input for cleaning up coverage records
 */
export interface CleanupCoverageBatchInput {
  retentionDays: number;
  batchSize: number;
}

/**
 * Output from cleaning up coverage records
 */
export interface CleanupCoverageBatchOutput {
  deleted: number;
  hasMore: boolean;
}

/**
 * Activity: Clean up old ActivityItem records in batches
 * Soft-deletes items older than retentionDays that haven't been deleted yet
 */
export async function cleanupActivityBatch(
  input: CleanupActivityBatchInput
): Promise<CleanupActivityBatchOutput> {
  const { retentionDays, batchSize } = input;

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

  // Find items to soft-delete (not already deleted and older than cutoff)
  const itemsToDelete = await db.activityItem.findMany({
    where: {
      deletedAt: null,
      createdAt: {
        lt: cutoffDate,
      },
    },
    select: { id: true },
    take: batchSize,
  });

  if (itemsToDelete.length === 0) {
    return { deleted: 0, hasMore: false };
  }

  // Soft-delete the batch
  const result = await db.activityItem.updateMany({
    where: {
      id: { in: itemsToDelete.map((item) => item.id) },
    },
    data: {
      deletedAt: new Date(),
    },
  });

  // Check if there are more items to process
  const remainingCount = await db.activityItem.count({
    where: {
      deletedAt: null,
      createdAt: {
        lt: cutoffDate,
      },
    },
  });

  return {
    deleted: result.count,
    hasMore: remainingCount > 0,
  };
}

/**
 * Activity: Hard-delete old soft-deleted ActivityItem records
 * Permanently removes items that were soft-deleted more than retentionDays ago
 */
export async function hardDeleteActivityBatch(
  input: CleanupActivityBatchInput
): Promise<CleanupActivityBatchOutput> {
  const { retentionDays, batchSize } = input;

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

  // Find soft-deleted items older than cutoff
  const itemsToDelete = await db.activityItem.findMany({
    where: {
      deletedAt: {
        not: null,
        lt: cutoffDate,
      },
    },
    select: { id: true },
    take: batchSize,
  });

  if (itemsToDelete.length === 0) {
    return { deleted: 0, hasMore: false };
  }

  // Hard-delete the batch
  const result = await db.activityItem.deleteMany({
    where: {
      id: { in: itemsToDelete.map((item) => item.id) },
    },
  });

  // Check if there are more items to process
  const remainingCount = await db.activityItem.count({
    where: {
      deletedAt: {
        not: null,
        lt: cutoffDate,
      },
    },
  });

  return {
    deleted: result.count,
    hasMore: remainingCount > 0,
  };
}

/**
 * Activity: Clean up old ActivityCoverage records in batches
 * Deletes coverage records older than retentionDays
 */
export async function cleanupCoverageBatch(
  input: CleanupCoverageBatchInput
): Promise<CleanupCoverageBatchOutput> {
  const { retentionDays, batchSize } = input;

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

  // Find coverage records to delete
  const recordsToDelete = await db.activityCoverage.findMany({
    where: {
      date: {
        lt: cutoffDate,
      },
    },
    select: { id: true },
    take: batchSize,
  });

  if (recordsToDelete.length === 0) {
    return { deleted: 0, hasMore: false };
  }

  // Delete the batch
  const result = await db.activityCoverage.deleteMany({
    where: {
      id: { in: recordsToDelete.map((record) => record.id) },
    },
  });

  // Check if there are more records to process
  const remainingCount = await db.activityCoverage.count({
    where: {
      date: {
        lt: cutoffDate,
      },
    },
  });

  return {
    deleted: result.count,
    hasMore: remainingCount > 0,
  };
}
