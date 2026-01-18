/**
 * YouTube Queue Processor Workflow
 *
 * 队列处理器工作流 - 批量处理 YouTube 视频
 *
 * 功能:
 * - 动态并发控制
 * - DashScope 速率限制
 * - 成本预算检查
 * - 信号处理 (暂停/恢复/取消)
 * - 详细日志记录
 */

import {
  condition,
  defineSignal,
  ParentClosePolicy,
  setHandler,
  sleep,
  startChild,
  workflowInfo,
} from '@temporalio/workflow';

import type {
  YouTubeProcessingOutput,
  YouTubeQueueProcessorInput,
  YouTubeQueueProcessorOutput,
} from '../interfaces/youtube';
import {
  dashboardActivities,
  notificationActivities,
  youtubeActivities,
  youtubeLogActivities,
  youtubeQueueActivities,
} from '../shared/activity-proxies';

// ============================================
// Signals
// ============================================

export const pauseSignal = defineSignal('pause');
export const resumeSignal = defineSignal('resume');
export const cancelSignal = defineSignal('cancel');

// ============================================
// Workflow Implementation
// ============================================

export async function youtubeQueueProcessorWorkflow(
  input: YouTubeQueueProcessorInput
): Promise<YouTubeQueueProcessorOutput> {
  const {
    triggeredBy,
    batchId: providedBatchId,
    maxConcurrent = 5,
    maxDurationMinutes = 240, // 4 hours default
  } = input;

  // Workflow state
  let isPaused = false;
  let isCancelled = false;
  let stoppedReason: YouTubeQueueProcessorOutput['stoppedReason'] = 'completed';

  // Set up signal handlers
  setHandler(pauseSignal, () => {
    isPaused = true;
    console.info('[YouTube Queue] Received pause signal');
  });

  setHandler(resumeSignal, () => {
    isPaused = false;
    console.info('[YouTube Queue] Received resume signal');
  });

  setHandler(cancelSignal, () => {
    isCancelled = true;
    console.info('[YouTube Queue] Received cancel signal');
  });

  const startTime = Date.now();
  const maxDurationMs = maxDurationMinutes * 60 * 1000;

  // 1. Create or use existing batch
  let batchId: string;
  let totalVideos: number;

  if (providedBatchId) {
    batchId = providedBatchId;
    const stats = await youtubeQueueActivities.getQueueStats();
    totalVideos = stats.totalQueued + stats.totalProcessing;
  } else {
    const batch = await youtubeQueueActivities.createProcessingBatch(triggeredBy, maxConcurrent);
    batchId = batch.batchId;
    totalVideos = batch.totalVideos;
  }

  // Record workflow ID for signal handling
  const { workflowId } = workflowInfo();
  await youtubeQueueActivities.setBatchWorkflowId(batchId, workflowId);

  console.info(`[YouTube Queue] Batch started`, {
    batchId,
    totalVideos,
    maxConcurrent,
    triggeredBy,
    workflowId,
  });

  if (totalVideos === 0) {
    console.info('[YouTube Queue] No videos in queue, completing immediately');
    return {
      success: true,
      batchId,
      processedCount: 0,
      failedCount: 0,
      skippedCount: 0,
      totalCost: 0,
      duration: 0,
      stoppedReason: 'completed',
    };
  }

  // Track active child workflows
  const activeWorkflows = new Map<
    string,
    { promise: Promise<YouTubeProcessingOutput>; videoId: string }
  >();

  // Counters
  let processedCount = 0;
  let failedCount = 0;
  let skippedCount = 0;
  const totalCost = 0;

  // 2. Main processing loop
  while (!isCancelled) {
    // Check timeout
    if (Date.now() - startTime > maxDurationMs) {
      console.info('[YouTube Queue] Timeout reached');
      stoppedReason = 'timeout';
      break;
    }

    // Check if paused
    if (isPaused) {
      await youtubeQueueActivities.setBatchPaused(batchId, true);
      // Wait for resume or cancel signal
      await condition(() => !isPaused || isCancelled, '1m');

      if (!isPaused && !isCancelled) {
        await youtubeQueueActivities.setBatchPaused(batchId, false);
      }
      continue;
    }

    // Check budget
    const budgetStatus = await youtubeQueueActivities.checkBudget();
    if (!budgetStatus.canProceed) {
      console.warn('[YouTube Queue] Budget exceeded:', budgetStatus.reason);
      stoppedReason = 'budget_exceeded';

      // Notify budget exceeded
      try {
        await notificationActivities.notifyBudgetExceeded(budgetStatus.dailyBudget ?? 0);
      } catch (notifyError) {
        console.warn('[YouTube Queue] Failed to send budget notification:', notifyError);
      }

      break;
    }

    // Calculate available slots
    const availableSlots = maxConcurrent - activeWorkflows.size;

    // Update batch concurrency tracking
    try {
      await youtubeLogActivities.updateBatchConcurrency(batchId, activeWorkflows.size);
    } catch (logError) {
      // Don't fail on logging errors
      console.warn('[YouTube Queue] Failed to update batch concurrency:', logError);
    }

    // If no slots available, wait for any workflow to complete
    if (availableSlots <= 0) {
      if (activeWorkflows.size > 0) {
        // Wait for at least one to complete
        await Promise.race([...activeWorkflows.values()].map((w) => w.promise.catch(() => {})));

        // Clean up completed workflows
        await cleanupCompletedWorkflows();
      }
      continue;
    }

    // Fetch next videos from queue
    const queueItems = await youtubeQueueActivities.fetchNextFromQueue(availableSlots);

    if (queueItems.length === 0) {
      // No more items in queue
      if (activeWorkflows.size === 0) {
        // All done
        console.info('[YouTube Queue] Queue empty and no active workflows');
        stoppedReason = 'completed';
        break;
      }

      // Wait for active workflows to complete
      await Promise.race([...activeWorkflows.values()].map((w) => w.promise.catch(() => {})));
      await cleanupCompletedWorkflows();
      continue;
    }

    // Start child workflows for each queue item
    for (const item of queueItems) {
      console.info(`[YouTube Queue] Starting processing for video ${item.videoId}`, {
        priority: item.priority,
        priorityReason: item.priorityReason,
        attemptCount: item.attemptCount,
      });

      try {
        // Prepare video: fetch details and create job
        const videoInfo = await youtubeActivities.prepareVideoForProcessing(
          item.videoId,
          triggeredBy
        );

        // Skip if already processed
        if (videoInfo.alreadyProcessed) {
          console.info(`[YouTube Queue] Video already processed: ${item.videoId}`);
          skippedCount++;
          await youtubeQueueActivities.updateQueueItemStatus(item.videoId, 'SKIPPED');
          await youtubeQueueActivities.updateBatchProgress(batchId, { skippedVideos: 1 });
          continue;
        }

        // Skip if another job is already running
        if (videoInfo.alreadyRunning) {
          console.info(`[YouTube Queue] Job already running for video: ${item.videoId}`);
          skippedCount++;
          await youtubeQueueActivities.updateQueueItemStatus(item.videoId, 'SKIPPED');
          await youtubeQueueActivities.updateBatchProgress(batchId, { skippedVideos: 1 });
          continue;
        }

        // Start child workflow with proper video info
        const childWorkflowId = `youtube-process-${item.videoId}-${batchId}`;

        const handle = await startChild('youtubeProcessingWorkflow', {
          workflowId: childWorkflowId,
          taskQueue: 'node-queue',
          args: [
            {
              videoId: videoInfo.videoId,
              youtubeVideoId: videoInfo.youtubeVideoId,
              title: videoInfo.title,
              description: videoInfo.description,
              duration: videoInfo.duration,
              userId: triggeredBy,
              jobId: videoInfo.jobId,
              forceReprocess: false,
            },
          ],
          parentClosePolicy: ParentClosePolicy.ABANDON, // Let child continue even if parent stops
        });

        // Track the promise
        const promise = handle.result();
        activeWorkflows.set(item.videoId, { promise, videoId: item.videoId });

        // Set up completion handler (non-blocking)
        promise
          .then(async (result) => {
            await handleVideoCompletion(item.videoId, result);
          })
          .catch(async (error) => {
            await handleVideoFailure(item.videoId, error);
          });
      } catch (error) {
        console.error(`[YouTube Queue] Failed to start workflow for ${item.videoId}:`, error);
        await youtubeQueueActivities.updateQueueItemStatus(
          item.videoId,
          'FAILED',
          error instanceof Error ? error.message : String(error)
        );
        failedCount++;
        await youtubeQueueActivities.updateBatchProgress(batchId, { failedVideos: 1 });
      }
    }

    // Brief pause before next iteration
    await sleep('5s');
  }

  // 3. Wait for all active workflows to complete (with timeout)
  if (activeWorkflows.size > 0) {
    console.info(
      `[YouTube Queue] Waiting for ${activeWorkflows.size} active workflows to complete...`
    );

    const waitTimeout = Math.min(
      5 * 60 * 1000, // 5 minutes max wait
      maxDurationMs - (Date.now() - startTime)
    );

    if (waitTimeout > 0) {
      await Promise.race([
        Promise.allSettled([...activeWorkflows.values()].map((w) => w.promise)),
        sleep(`${waitTimeout}ms`),
      ]);
    }

    // Final cleanup
    await cleanupCompletedWorkflows();
  }

  // 4. Complete batch
  const result = await youtubeQueueActivities.completeBatch(batchId, stoppedReason);
  const duration = Math.floor((Date.now() - startTime) / 1000);

  // 5. Record dashboard activity
  try {
    await dashboardActivities.recordDashboardActivity({
      type: 'YOUTUBE_PROCESS',
      title: `YouTube 批量处理完成`,
      summary: `处理 ${processedCount} 个视频，失败 ${failedCount} 个`,
      itemCount: processedCount,
      contentType: 'youtube',
      triggeredBy,
      status: failedCount === 0 ? 'SUCCESS' : processedCount > 0 ? 'PARTIAL' : 'FAILED',
    });
  } catch (error) {
    console.warn('[YouTube Queue] Failed to record dashboard activity:', error);
  }

  // 6. Send processing complete notification
  try {
    await notificationActivities.notifyProcessingComplete({
      batchId,
      processedCount: result.processedCount,
      failedCount: result.failedCount,
      totalCost: result.totalCost,
    });
  } catch (notifyError) {
    // Don't fail the workflow if notification fails
    console.warn('[YouTube Queue] Failed to send processing notification:', notifyError);
  }

  console.info(`[YouTube Queue] Batch completed`, {
    batchId,
    processedCount,
    failedCount,
    skippedCount,
    totalCost,
    duration,
    stoppedReason,
  });

  return {
    success: stoppedReason === 'completed' || processedCount > 0,
    batchId,
    processedCount: result.processedCount,
    failedCount: result.failedCount,
    skippedCount: result.skippedCount,
    totalCost: result.totalCost,
    duration: result.duration,
    stoppedReason,
  };

  // Helper functions (defined inside workflow for closure access)

  async function handleVideoCompletion(
    videoId: string,
    result: YouTubeProcessingOutput
  ): Promise<void> {
    activeWorkflows.delete(videoId);

    if (result.success) {
      processedCount++;
      await youtubeQueueActivities.updateQueueItemStatus(videoId, 'COMPLETED');
      await youtubeQueueActivities.updateBatchProgress(batchId, { completedVideos: 1 });
      console.info(`[YouTube Queue] Video completed: ${videoId}`);
    } else if (result.skipped) {
      skippedCount++;
      await youtubeQueueActivities.updateQueueItemStatus(videoId, 'SKIPPED');
      await youtubeQueueActivities.updateBatchProgress(batchId, { skippedVideos: 1 });
      console.info(`[YouTube Queue] Video skipped: ${videoId}`);
    } else {
      failedCount++;
      await youtubeQueueActivities.updateQueueItemStatus(videoId, 'FAILED', result.error);
      await youtubeQueueActivities.updateBatchProgress(batchId, { failedVideos: 1 });
      console.warn(`[YouTube Queue] Video failed: ${videoId}`, result.error);
    }

    // Record cost if available
    // Note: Cost tracking would need to be returned from the child workflow
  }

  async function handleVideoFailure(videoId: string, error: unknown): Promise<void> {
    activeWorkflows.delete(videoId);
    failedCount++;

    const errorMessage = error instanceof Error ? error.message : String(error);
    await youtubeQueueActivities.updateQueueItemStatus(videoId, 'FAILED', errorMessage);
    await youtubeQueueActivities.updateBatchProgress(batchId, { failedVideos: 1 });

    console.error(`[YouTube Queue] Video workflow error: ${videoId}`, errorMessage);
  }

  async function cleanupCompletedWorkflows(): Promise<void> {
    // Check each active workflow
    for (const [videoId, entry] of activeWorkflows.entries()) {
      try {
        // Use Promise.race with zero timeout to check if settled
        const settled = await Promise.race([
          entry.promise.then(() => true).catch(() => true),
          Promise.resolve(false),
        ]);

        if (settled) {
          activeWorkflows.delete(videoId);
        }
      } catch {
        // Workflow still running
      }
    }
  }
}
