/**
 * YouTube Single Channel Sync Workflow
 * Syncs videos from a single YouTube channel
 * Includes logging support via YouTubeLogActivities
 */

import type { YouTubeChannelSyncInput, YouTubeChannelSyncOutput } from '../interfaces/youtube';
import {
  notificationActivities,
  youtubeActivities,
  youtubeLogActivities,
} from '../shared/activity-proxies';

/**
 * YouTube Single Channel Sync Workflow
 * Used for manual sync trigger from the UI
 *
 * Flow:
 * 1. Create sync log entry
 * 2. Fetch channel info from database
 * 3. Fetch videos from YouTube API
 * 4. Save new videos to database
 * 5. Update sync log with results
 * 6. Send notification
 */
export async function youtubeChannelSyncWorkflow(
  input: YouTubeChannelSyncInput
): Promise<YouTubeChannelSyncOutput> {
  const { sourceId, jobId, userId, sourceUrl, config } = input;

  // Extract channel ID from config or URL
  const channelId = (config as { channelId?: string })?.channelId ?? extractChannelId(sourceUrl);

  if (!channelId) {
    return {
      success: false,
      channelId: '',
      newVideoCount: 0,
      error: '无法获取频道 ID',
    };
  }

  // Sync logging state
  let syncLogId: string | null = null;
  const startTime = Date.now();

  try {
    // Step 1: Get channel info from database
    const channel = await youtubeActivities.getChannelBySourceId(channelId);

    if (!channel) {
      return {
        success: false,
        channelId,
        newVideoCount: 0,
        error: '频道不存在',
      };
    }

    // Step 2: Create sync log for this single-channel sync
    try {
      syncLogId = await youtubeLogActivities.createSyncLog({
        syncType: 'manual',
        totalChannels: 1,
      });
    } catch (logError) {
      console.warn('[YouTube Channel Sync] Failed to create sync log:', logError);
    }

    // Step 3: Fetch videos from YouTube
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
      // Regular sync: fetch videos published since last sync
      const lastSyncAt = channel.lastSyncAt.toISOString();
      videos = await youtubeActivities.fetchChannelVideosWithFilter(channel.channelId, lastSyncAt);
    }

    // Step 4: Always update lastSyncAt regardless of whether new videos were found
    await youtubeActivities.updateChannelSyncTime(channel.channelId);

    // Step 5: Save videos to database if any found
    let savedCount = 0;
    const savedVideoIds: string[] = [];

    if (videos.length > 0) {
      const result = await youtubeActivities.saveChannelVideos(videos);
      savedCount = result.savedCount;
      savedVideoIds.push(...result.savedVideoIds);
    }

    // Step 6: Record channel sync result to log
    if (syncLogId) {
      try {
        await youtubeLogActivities.recordChannelSync({
          syncLogId,
          channelId: channel.channelId,
          channelName: channel.channelName,
          status: 'success',
          videosFound: videos.length,
          durationMs: Date.now() - startTime,
        });

        // Complete the sync log
        await youtubeLogActivities.completeSyncLog({
          syncLogId,
          status: 'completed',
        });
      } catch (logError) {
        console.warn('[YouTube Channel Sync] Failed to record channel sync:', logError);
      }
    }

    // Step 7: Send notification
    try {
      await notificationActivities.notifySyncComplete({
        syncLogId: syncLogId ?? jobId,
        successChannels: 1,
        failedChannels: 0,
        totalChannels: 1,
        newVideosFound: savedCount,
      });
    } catch (notifyError) {
      console.warn('[YouTube Channel Sync] Failed to send notification:', notifyError);
    }

    return {
      success: true,
      channelId,
      newVideoCount: savedCount,
      savedVideoIds,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Record failed sync to log
    if (syncLogId) {
      try {
        await youtubeLogActivities.completeSyncLog({
          syncLogId,
          status: 'failed',
        });
      } catch (logError) {
        console.warn('[YouTube Channel Sync] Failed to complete sync log on error:', logError);
      }
    }

    // Send failure notification
    try {
      await notificationActivities.notifySyncComplete({
        syncLogId: syncLogId ?? jobId,
        successChannels: 0,
        failedChannels: 1,
        totalChannels: 1,
        newVideosFound: 0,
      });
    } catch (notifyError) {
      console.warn('[YouTube Channel Sync] Failed to send failure notification:', notifyError);
    }

    return {
      success: false,
      channelId,
      newVideoCount: 0,
      error: errorMessage,
    };
  }
}

/**
 * Extract channel ID from various YouTube URL formats
 */
function extractChannelId(url: string): string | null {
  if (!url) return null;

  // Handle @username format
  const usernameMatch = url.match(/youtube\.com\/@([^/?\s]+)/);
  if (usernameMatch) {
    return usernameMatch[1] ?? null;
  }

  // Handle /channel/UC... format
  const channelMatch = url.match(/youtube\.com\/channel\/(UC[^/?\s]+)/);
  if (channelMatch) {
    return channelMatch[1] ?? null;
  }

  // Handle /c/channelname format
  const customMatch = url.match(/youtube\.com\/c\/([^/?\s]+)/);
  if (customMatch) {
    return customMatch[1] ?? null;
  }

  return null;
}
