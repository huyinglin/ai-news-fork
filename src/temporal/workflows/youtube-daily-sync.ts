/**
 * YouTube Daily Sync Workflow
 * Fetches videos from subscribed channels published today
 * Optionally triggers AI processing for new videos
 *
 * Schedule: Daily at 04:00 Asia/Shanghai (20:00 UTC previous day)
 *
 * Updated: 集成队列处理器工作流，支持批量视频自动处理
 */

import { ParentClosePolicy, startChild } from '@temporalio/workflow';
import type { YouTubeDailySyncInput, YouTubeDailySyncOutput } from '../interfaces/youtube';
import {
  notificationActivities,
  youtubeActivities,
  youtubeLogActivities,
  youtubeQueueActivities,
} from '../shared/activity-proxies';

// ============================================
// Constants
// ============================================

/** Default timezone for sync */
const DEFAULT_TIMEZONE = 'Asia/Shanghai';

// ============================================
// Helper Functions
// ============================================

/**
 * Calculate the start of "today" in the specified timezone
 * Returns an ISO string for the YouTube API publishedAfter parameter
 */
function getTodayStartInTimezone(timezone: string): string {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;

  // Return ISO string with timezone offset
  // Asia/Shanghai is UTC+8
  return `${year}-${month}-${day}T00:00:00+08:00`;
}

// ============================================
// Workflow
// ============================================

/**
 * YouTube Daily Sync Workflow
 *
 * Flow:
 * 1. Get sync settings (timezone, auto-process settings)
 * 2. Get all active YouTube channels
 * 3. For each channel, fetch videos published today
 * 4. Save new videos to database
 * 5. If auto-process enabled, trigger AI processing for new videos
 *
 * @param input - Workflow input
 * @returns Sync result with counts
 */
export async function youtubeDailySyncWorkflow(
  input: YouTubeDailySyncInput = {}
): Promise<YouTubeDailySyncOutput> {
  const { triggeredBy = 'schedule' } = input;

  // Sync logging state
  let syncLogId: string | null = null;
  let successChannels = 0;
  let failedChannels = 0;

  try {
    // Step 1: Get sync settings
    const settings = await youtubeActivities.getSyncSettings();
    const timezone = input.timezone ?? settings.syncTimezone ?? DEFAULT_TIMEZONE;

    // Step 2: Calculate today's start time
    const todayStart = getTodayStartInTimezone(timezone);

    // Step 3: Get all active channels
    const channels = await youtubeActivities.getActiveChannels();

    if (channels.length === 0) {
      return {
        success: true,
        channelCount: 0,
        newVideoCount: 0,
        processedVideoCount: 0,
      };
    }

    // Step 4: Create sync log
    try {
      syncLogId = await youtubeLogActivities.createSyncLog({
        syncType: triggeredBy === 'schedule' ? 'scheduled' : 'manual',
        totalChannels: channels.length,
      });
    } catch (error) {
      // Don't fail the workflow if logging fails
      console.warn('[YouTube Sync] Failed to create sync log:', error);
    }

    // Step 5: Fetch and save videos for each channel
    let totalNewVideos = 0;
    const allSavedVideoIds: string[] = [];
    const errors: string[] = [];

    for (const channel of channels) {
      const channelStartTime = Date.now();
      let channelVideosFound = 0;
      let channelStatus: 'success' | 'failed' | 'skipped' = 'success';
      let channelError: string | undefined;

      try {
        let videos: Array<{
          youtubeVideoId: string;
          channelId: string;
          title: string;
          description: string | null;
          thumbnailUrl: string | null;
          duration: number | null;
          publishedAt: string;
          viewCount: number | null;
          likeCount: number | null;
        }>;

        // Check if this is a new channel that has never been synced
        if (!channel.lastSyncAt) {
          // Initial sync: fetch recent videos without date filter
          videos = await youtubeActivities.fetchChannelVideosInitial(
            channel.channelId,
            50 // Fetch up to 50 recent videos for initial sync
          );
        } else {
          // Regular sync: fetch videos published after today's start
          videos = await youtubeActivities.fetchChannelVideosWithFilter(
            channel.channelId,
            todayStart
          );
        }

        // CRITICAL FIX: Always update lastSyncAt regardless of whether new videos were found
        // This ensures channels are properly marked as synced even when they have no new content
        await youtubeActivities.updateChannelSyncTime(channel.channelId);

        channelVideosFound = videos.length;

        if (videos.length > 0) {
          // Save videos to database
          const result = await youtubeActivities.saveChannelVideos(videos);
          totalNewVideos += result.savedCount;
          // Collect saved video IDs for auto-processing
          allSavedVideoIds.push(...result.savedVideoIds);
        }

        successChannels++;
      } catch (error) {
        // Log error but continue with other channels
        const errorMessage = error instanceof Error ? error.message : String(error);
        errors.push(`Channel ${channel.channelName}: ${errorMessage}`);
        channelStatus = 'failed';
        channelError = errorMessage;
        failedChannels++;
      }

      // Record channel sync result
      if (syncLogId) {
        try {
          await youtubeLogActivities.recordChannelSync({
            syncLogId,
            channelId: channel.channelId,
            channelName: channel.channelName,
            status: channelStatus,
            videosFound: channelVideosFound,
            durationMs: Date.now() - channelStartTime,
            errorMessage: channelError,
          });
        } catch (logError) {
          console.warn('[YouTube Sync] Failed to record channel sync:', logError);
        }
      }
    }

    // Step 6: Auto-process new videos via Queue Processor
    let processedVideoCount = 0;
    let processingBatchId: string | undefined;
    if (settings.autoProcessNewVideos && allSavedVideoIds.length > 0) {
      try {
        // Get queue settings
        const queueSettings = await youtubeQueueActivities.getQueueSettings();

        // Add all new videos to processing queue
        const addResult = await youtubeQueueActivities.addToProcessingQueue(
          allSavedVideoIds,
          'daily_sync'
        );

        console.info(`[YouTube Sync] Added ${addResult.addedCount} videos to processing queue`);

        // Start queue processor workflow as child (non-blocking)
        if (addResult.addedCount > 0) {
          const workflowId = `youtube-queue-processor-${Date.now()}`;

          try {
            await startChild('youtubeQueueProcessorWorkflow', {
              workflowId,
              taskQueue: 'node-queue',
              args: [
                {
                  triggeredBy: 'daily_sync',
                  maxConcurrent: queueSettings.queueMaxConcurrent,
                  maxDurationMinutes: 240, // 4 hours max
                },
              ],
              parentClosePolicy: ParentClosePolicy.ABANDON, // Let child continue independently
            });

            console.info(`[YouTube Sync] Started queue processor workflow: ${workflowId}`);
            processedVideoCount = addResult.addedCount;
            // Extract batch ID from workflow ID for linking
            processingBatchId = workflowId;
          } catch (startError) {
            // Don't fail the sync if queue processor fails to start
            const errorMessage =
              startError instanceof Error ? startError.message : String(startError);
            errors.push(`Failed to start queue processor: ${errorMessage}`);
          }
        }
      } catch (processError) {
        const errorMessage =
          processError instanceof Error ? processError.message : String(processError);
        errors.push(`Auto-process failed: ${errorMessage}`);
      }
    }

    // Step 7: Complete sync log
    if (syncLogId) {
      try {
        await youtubeLogActivities.completeSyncLog({
          syncLogId,
          status: errors.length === 0 ? 'completed' : 'failed',
          processingBatchId,
        });
      } catch (logError) {
        console.warn('[YouTube Sync] Failed to complete sync log:', logError);
      }
    }

    // Step 8: Send notification if channels were processed
    if (channels.length > 0) {
      try {
        await notificationActivities.notifySyncComplete({
          syncLogId: syncLogId ?? 'unknown',
          successChannels,
          failedChannels,
          totalChannels: channels.length,
          newVideosFound: totalNewVideos,
        });
      } catch (notifyError) {
        // Don't fail the workflow if notification fails
        console.warn('[YouTube Sync] Failed to send sync notification:', notifyError);
      }
    }

    // Return success even if some channels failed
    return {
      success: errors.length === 0,
      channelCount: channels.length,
      newVideoCount: totalNewVideos,
      processedVideoCount,
      error: errors.length > 0 ? errors.join('; ') : undefined,
    };
  } catch (error) {
    // Complete sync log with failed status on error
    if (syncLogId) {
      try {
        await youtubeLogActivities.completeSyncLog({
          syncLogId,
          status: 'failed',
        });
      } catch (logError) {
        console.warn('[YouTube Sync] Failed to complete sync log on error:', logError);
      }
    }

    const errorMessage = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      channelCount: 0,
      newVideoCount: 0,
      processedVideoCount: 0,
      error: errorMessage,
    };
  }
}
