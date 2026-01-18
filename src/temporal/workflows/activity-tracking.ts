/**
 * Activity Tracking Workflows
 * T13: fetchActivityByDateWorkflow - Fetches GitHub activity for a specific date
 * T21: generateReportWorkflow - Generates an AI-powered activity report
 * T24: cleanupActivityDataWorkflow - Cleans up old activity data in batches
 */

import { sleep } from '@temporalio/workflow';
import type {
  ActivityItemData,
  FetchActivityByDateInput,
  FetchActivityByDateOutput,
  GenerateReportWorkflowInput,
  GenerateReportWorkflowOutput,
  RateLimitedError,
} from '../interfaces';
import {
  activityTrackingActivities,
  cleanupActivities,
  reportGenerationActivities,
} from '../shared/activity-proxies';
import { isRateLimitedError } from '../shared/helpers';

// ============================================
// Cleanup Workflow Input/Output Interfaces
// ============================================

/**
 * Cleanup Activity Data Workflow Input
 */
export interface CleanupActivityDataInput {
  batchSize?: number; // Default: 1000
  activityRetentionDays?: number; // Default: 90
  coverageRetentionDays?: number; // Default: 90
  hardDeleteAfterDays?: number; // Default: 180 (soft-deleted items)
}

/**
 * Cleanup Activity Data Workflow Output
 */
export interface CleanupActivityDataOutput {
  activityItemsSoftDeleted: number;
  activityItemsHardDeleted: number;
  coverageDeleted: number;
}

// ============================================
// Workflow Implementations
// ============================================

/**
 * Fetch Activity By Date Workflow
 * T13: Fetches GitHub activity for a specific date
 *
 * Flow:
 * 1. Check coverage - if already covered, return early
 * 2. Fetch GitHub data for the date
 * 3. Sanitize the data
 * 4. Save to database
 *
 * Rate limit handling:
 * - Catches RATE_LIMITED errors
 * - Sleeps for the retry-after duration
 * - Retries up to 3 times
 */
export async function fetchActivityByDateWorkflow(
  input: FetchActivityByDateInput
): Promise<FetchActivityByDateOutput> {
  const { subscriptionId, repoOwner, repoName, date } = input;
  const MAX_RATE_LIMIT_RETRIES = 3;

  try {
    // Step 1: Check if this date is already covered
    const coverage = await activityTrackingActivities.checkCoverage({
      subscriptionId,
      date,
    });

    if (coverage.isCovered) {
      // Already fetched, return early
      return {
        success: true,
        itemsCount: coverage.itemCount,
      };
    }

    // Step 2: Fetch GitHub activity with rate limit retry handling
    let activities: ActivityItemData[] = [];
    let rateLimitRetries = 0;

    while (rateLimitRetries < MAX_RATE_LIMIT_RETRIES) {
      try {
        activities = await activityTrackingActivities.fetchGitHubActivityByDate({
          owner: repoOwner,
          repo: repoName,
          date,
        });
        break; // Success, exit retry loop
      } catch (error) {
        // Check if this is a rate limit error
        if (isRateLimitedError(error)) {
          rateLimitRetries++;
          if (rateLimitRetries >= MAX_RATE_LIMIT_RETRIES) {
            return {
              success: false,
              itemsCount: 0,
              error: `Rate limited after ${MAX_RATE_LIMIT_RETRIES} retries`,
            };
          }
          // Sleep for the retry-after duration
          const sleepMs = (error as RateLimitedError).retryAfter * 1000;
          await sleep(Math.min(sleepMs, 5 * 60 * 1000)); // Cap at 5 minutes
        } else {
          throw error;
        }
      }
    }

    // Step 3: Sanitize the data
    // sanitizeActivityItems is called as an activity for consistency
    const sanitizedActivities = await activityTrackingActivities.sanitizeActivityItems(activities);

    // Step 4: Save to database
    const saveResult = await activityTrackingActivities.saveActivityItems({
      subscriptionId,
      date,
      items: sanitizedActivities,
    });

    return {
      success: true,
      itemsCount: saveResult.savedCount,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    return {
      success: false,
      itemsCount: 0,
      error: errorMessage,
    };
  }
}

/**
 * Generate Report Workflow
 * T21: Generates an AI-powered activity report for a subscription
 *
 * Flow:
 * 1. Get activities for the date range
 * 2. Generate AI report from activities
 * 3. Save report to database
 *
 * Returns success with reportId or undefined if no activities
 */
export async function generateReportWorkflow(
  input: GenerateReportWorkflowInput
): Promise<GenerateReportWorkflowOutput> {
  const { subscriptionId, userId, repoOwner, repoName, startDate, endDate } = input;

  try {
    // Step 1: Get activities for the date range
    const activities = await reportGenerationActivities.getActivitiesForReport({
      subscriptionId,
      startDate,
      endDate,
    });

    // If no activities, return success but no report
    if (activities.length === 0) {
      return {
        success: true,
        reportId: undefined,
        title: undefined,
      };
    }

    // Step 2: Generate AI report
    const aiReport = await reportGenerationActivities.generateAIReport({
      owner: repoOwner,
      repo: repoName,
      activities,
      periodStart: startDate,
      periodEnd: endDate,
    });

    // Step 3: Save the report
    const { reportId } = await reportGenerationActivities.saveActivityReport({
      userId,
      subscriptionId,
      title: aiReport.title,
      content: aiReport.content,
      summary: aiReport.summary,
      periodStart: startDate,
      periodEnd: endDate,
    });

    return {
      success: true,
      reportId,
      title: aiReport.title,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Cleanup Activity Data Workflow
 * T24: Cleans up old activity data in batches
 *
 * Flow:
 * 1. Soft-delete ActivityItems older than activityRetentionDays
 * 2. Hard-delete soft-deleted ActivityItems older than hardDeleteAfterDays
 * 3. Delete ActivityCoverage older than coverageRetentionDays
 *
 * Each step processes in batches with sleep between batches
 * to avoid overwhelming the database
 */
export async function cleanupActivityDataWorkflow(
  input: CleanupActivityDataInput = {}
): Promise<CleanupActivityDataOutput> {
  const {
    batchSize = 1000,
    activityRetentionDays = 90,
    coverageRetentionDays = 90,
    hardDeleteAfterDays = 180,
  } = input;

  const BATCH_SLEEP_MS = 5000; // 5 seconds between batches
  const MAX_CLEANUP_ITERATIONS = 1000; // Safety limit to prevent infinite loops

  let activityItemsSoftDeleted = 0;
  let activityItemsHardDeleted = 0;
  let coverageDeleted = 0;

  // Step 1: Soft-delete old ActivityItems
  let hasMoreToSoftDelete = true;
  let softDeleteIterations = 0;
  while (hasMoreToSoftDelete && softDeleteIterations < MAX_CLEANUP_ITERATIONS) {
    softDeleteIterations++;
    const result = await cleanupActivities.cleanupActivityBatch({
      retentionDays: activityRetentionDays,
      batchSize,
    });

    activityItemsSoftDeleted += result.deleted;
    hasMoreToSoftDelete = result.hasMore;

    if (hasMoreToSoftDelete) {
      await sleep(BATCH_SLEEP_MS);
    }
  }
  if (softDeleteIterations >= MAX_CLEANUP_ITERATIONS) {
    console.warn(
      `[CleanupWorkflow] Soft-delete reached max iterations (${MAX_CLEANUP_ITERATIONS}), deleted ${activityItemsSoftDeleted} items`
    );
  }

  // Step 2: Hard-delete old soft-deleted ActivityItems
  let hasMoreToHardDelete = true;
  let hardDeleteIterations = 0;
  while (hasMoreToHardDelete && hardDeleteIterations < MAX_CLEANUP_ITERATIONS) {
    hardDeleteIterations++;
    const result = await cleanupActivities.hardDeleteActivityBatch({
      retentionDays: hardDeleteAfterDays,
      batchSize,
    });

    activityItemsHardDeleted += result.deleted;
    hasMoreToHardDelete = result.hasMore;

    if (hasMoreToHardDelete) {
      await sleep(BATCH_SLEEP_MS);
    }
  }
  if (hardDeleteIterations >= MAX_CLEANUP_ITERATIONS) {
    console.warn(
      `[CleanupWorkflow] Hard-delete reached max iterations (${MAX_CLEANUP_ITERATIONS}), deleted ${activityItemsHardDeleted} items`
    );
  }

  // Step 3: Delete old ActivityCoverage records
  let hasMoreCoverage = true;
  let coverageIterations = 0;
  while (hasMoreCoverage && coverageIterations < MAX_CLEANUP_ITERATIONS) {
    coverageIterations++;
    const result = await cleanupActivities.cleanupCoverageBatch({
      retentionDays: coverageRetentionDays,
      batchSize,
    });

    coverageDeleted += result.deleted;
    hasMoreCoverage = result.hasMore;

    if (hasMoreCoverage) {
      await sleep(BATCH_SLEEP_MS);
    }
  }
  if (coverageIterations >= MAX_CLEANUP_ITERATIONS) {
    console.warn(
      `[CleanupWorkflow] Coverage cleanup reached max iterations (${MAX_CLEANUP_ITERATIONS}), deleted ${coverageDeleted} records`
    );
  }

  return {
    activityItemsSoftDeleted,
    activityItemsHardDeleted,
    coverageDeleted,
  };
}
