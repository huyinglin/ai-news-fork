/**
 * GitHub Sentinel Workflows
 * T036: processDailyUpdates with jitter and concurrency control
 * T037: processWeeklyUpdates with jitter and concurrency control
 * T051-T053: Main workflow definitions
 * T079-T081: Report cleanup workflows
 */

import { sleep, startChild, workflowInfo } from '@temporalio/workflow';
import type {
  BatchUpdateInput,
  BatchUpdateOutput,
  GitHubSentinelWorkflowInput,
  GitHubSentinelWorkflowOutput,
} from '../interfaces';
import { nodeActivities } from '../shared/activity-proxies';
import { calculateJitter, chunkArray } from '../shared/helpers';

// Configuration constants
export const BATCH_CONCURRENCY = 10; // Max concurrent workflow executions
export const JITTER_MAX_MS = 60 * 60 * 1000; // 1 hour max jitter

/**
 * Main GitHub Sentinel Workflow
 * Processes a single subscription: fetch updates -> analyze -> notify
 */
export async function githubSentinelWorkflow(
  input: GitHubSentinelWorkflowInput
): Promise<GitHubSentinelWorkflowOutput> {
  const { subscriptionId, userId, repoOwner, repoName, userEmail, notifyPref } = input;

  try {
    // Step 1: Fetch GitHub updates
    const fetchResult = await nodeActivities.fetchGitHubUpdates({
      subscriptionId,
      owner: repoOwner,
      repo: repoName,
    });

    // Check if there are any changes
    const hasChanges =
      fetchResult.commits.length > 0 ||
      fetchResult.issues.length > 0 ||
      fetchResult.pullRequests.length > 0;

    if (!hasChanges) {
      return {
        success: true,
        hasChanges: false,
      };
    }

    // Step 2: Save repository update to database
    const repositoryUpdateId = await nodeActivities.saveRepositoryUpdate(fetchResult);

    // Step 3: Analyze with AI (Node.js worker using DashScope)
    const analysisResult = await nodeActivities.analyzeWithAI({
      owner: repoOwner,
      repo: repoName,
      commits: fetchResult.commits,
      issues: fetchResult.issues,
      pullRequests: fetchResult.pullRequests,
      period: 'weekly', // or derive from subscription
    });

    // Step 4: Save report
    const { reportId } = await nodeActivities.saveReport({
      userId,
      repositoryUpdateId,
      title: analysisResult.title,
      content: analysisResult.content,
      summary: analysisResult.summary,
    });

    // Step 5: Send notifications (non-critical - don't fail workflow if this fails)
    if (notifyPref !== 'NONE') {
      try {
        await nodeActivities.sendNotifications({
          userId,
          reportId,
          repoName: `${repoOwner}/${repoName}`,
          notifyPref,
          email: userEmail,
        });
      } catch (notifyError) {
        // Log but don't fail the workflow - report was already generated successfully
        console.warn('Failed to send notifications:', notifyError);
      }
    }

    // Step 6: Update subscription status
    await nodeActivities.updateSubscriptionStatus(subscriptionId, 'ACTIVE');

    return {
      success: true,
      repositoryUpdateId,
      reportId,
      hasChanges: true,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Update status to indicate error
    try {
      await nodeActivities.updateSubscriptionStatus(subscriptionId, 'ERROR');
    } catch {
      // Ignore status update errors
    }

    return {
      success: false,
      hasChanges: false,
      error: errorMessage,
    };
  }
}

/**
 * Process Daily Updates Workflow
 * T036: Batch workflow with jitter and concurrency control
 * Runs daily at 02:00 with up to 1 hour jitter
 */
export async function processDailyUpdates(_input: BatchUpdateInput): Promise<BatchUpdateOutput> {
  const result: BatchUpdateOutput = {
    processedCount: 0,
    successCount: 0,
    failedCount: 0,
    errors: [],
  };

  // Get all daily subscriptions
  const subscriptions = await nodeActivities.getDailySubscriptions();
  result.processedCount = subscriptions.length;

  if (subscriptions.length === 0) {
    return result;
  }

  // Apply jitter to spread load
  const { workflowId, runId } = workflowInfo();
  const jitterMs = calculateJitter(workflowId, JITTER_MAX_MS);
  await sleep(jitterMs);

  // Process in batches with concurrency control
  const batches = chunkArray(subscriptions, BATCH_CONCURRENCY);

  for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
    const batch = batches[batchIndex]!;
    // Start child workflows in parallel
    // Use runId + batchIndex + itemIndex for deterministic workflow IDs
    const childHandles = await Promise.all(
      batch.map((sub, itemIndex) =>
        startChild(githubSentinelWorkflow, {
          workflowId: `sentinel-${sub.id}-${runId}-${batchIndex}-${itemIndex}`,
          args: [
            {
              subscriptionId: sub.id,
              userId: sub.userId,
              repoOwner: sub.repoOwner,
              repoName: sub.repoName,
              repoUrl: sub.repoUrl,
              userEmail: sub.userEmail,
              notifyPref: sub.notifyPref,
            },
          ],
        })
      )
    );

    // Wait for all child workflows to complete
    const results = await Promise.allSettled(childHandles.map((handle) => handle.result()));

    // Collect results
    for (let i = 0; i < results.length; i++) {
      const res = results[i];
      const sub = batch[i];

      if (res?.status === 'fulfilled' && res.value.success) {
        result.successCount++;
      } else {
        result.failedCount++;
        const errorMsg =
          res?.status === 'rejected' ? String(res.reason) : (res?.value?.error ?? 'Unknown error');
        result.errors.push({
          subscriptionId: sub?.id ?? 'unknown',
          error: errorMsg,
        });
      }
    }

    // Small delay between batches to avoid overwhelming services
    if (batchIndex < batches.length - 1) {
      await sleep(1000);
    }
  }

  return result;
}

/**
 * Process Weekly Updates Workflow
 * T037: Batch workflow with jitter and concurrency control
 * Runs weekly on Monday at 02:00 with up to 1 hour jitter
 */
export async function processWeeklyUpdates(_input: BatchUpdateInput): Promise<BatchUpdateOutput> {
  const result: BatchUpdateOutput = {
    processedCount: 0,
    successCount: 0,
    failedCount: 0,
    errors: [],
  };

  // Get all weekly subscriptions
  const subscriptions = await nodeActivities.getWeeklySubscriptions();
  result.processedCount = subscriptions.length;

  if (subscriptions.length === 0) {
    return result;
  }

  // Apply jitter to spread load
  const { workflowId, runId } = workflowInfo();
  const jitterMs = calculateJitter(workflowId, JITTER_MAX_MS);
  await sleep(jitterMs);

  // Process in batches with concurrency control
  const batches = chunkArray(subscriptions, BATCH_CONCURRENCY);

  for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
    const batch = batches[batchIndex]!;
    // Start child workflows in parallel
    // Use runId + batchIndex + itemIndex for deterministic workflow IDs
    const childHandles = await Promise.all(
      batch.map((sub, itemIndex) =>
        startChild(githubSentinelWorkflow, {
          workflowId: `sentinel-${sub.id}-${runId}-${batchIndex}-${itemIndex}`,
          args: [
            {
              subscriptionId: sub.id,
              userId: sub.userId,
              repoOwner: sub.repoOwner,
              repoName: sub.repoName,
              repoUrl: sub.repoUrl,
              userEmail: sub.userEmail,
              notifyPref: sub.notifyPref,
            },
          ],
        })
      )
    );

    // Wait for all child workflows to complete
    const results = await Promise.allSettled(childHandles.map((handle) => handle.result()));

    // Collect results
    for (let i = 0; i < results.length; i++) {
      const res = results[i];
      const sub = batch[i];

      if (res?.status === 'fulfilled' && res.value.success) {
        result.successCount++;
      } else {
        result.failedCount++;
        const errorMsg =
          res?.status === 'rejected' ? String(res.reason) : (res?.value?.error ?? 'Unknown error');
        result.errors.push({
          subscriptionId: sub?.id ?? 'unknown',
          error: errorMsg,
        });
      }
    }

    // Small delay between batches
    if (batchIndex < batches.length - 1) {
      await sleep(1000);
    }
  }

  return result;
}

/**
 * Report Cleanup Workflow
 * T079: Cleanup expired reports
 * Runs daily at 03:00 to soft-delete old reports
 */
export async function cleanupReports(): Promise<{ softDeleted: number; hardDeleted: number }> {
  // Step 1: Soft delete reports older than 30 days
  const softDeleted = await nodeActivities.softDeleteExpiredReports();

  // Step 2: Hard delete reports that were soft-deleted more than 7 days ago
  const hardDeleted = await nodeActivities.hardDeleteOldReports();

  return { softDeleted, hardDeleted };
}
