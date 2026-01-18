/**
 * RSS Daily Sync Workflow
 * Fetches and processes all active RSS subscription sources
 *
 * Schedule: Daily at 21:00 UTC (05:00 Asia/Shanghai next day)
 */

import { proxyActivities } from '@temporalio/workflow';
import type { RssFeedConfig } from '../interfaces/rss';
import { dashboardActivities } from '../shared/activity-proxies';

// ============================================
// Types
// ============================================

export interface RssDailySyncInput {
  triggeredBy?: string;
}

export interface RssDailySyncOutput {
  success: boolean;
  sourceCount: number;
  totalItemCount: number;
  successCount: number;
  failureCount: number;
  error?: string;
}

interface ActiveRssSource {
  id: string;
  name: string;
  sourceUrl: string;
  config: RssFeedConfig | null;
  userId: string;
}

// ============================================
// Activity Interface
// ============================================

interface RssDailySyncActivities {
  getActiveRssSources: () => Promise<ActiveRssSource[]>;
  createRssSyncJob: (sourceId: string, userId: string) => Promise<string>;
}

interface RssWorkflowActivities {
  startRssFetchJob: (
    sourceId: string,
    userId: string
  ) => Promise<{ jobId: string; alreadyRunning: boolean }>;
  fetchRssFeed: (
    feedUrl: string,
    etag?: string,
    lastModified?: string
  ) => Promise<{
    items: Array<{
      guid: string;
      title: string;
      link: string | null;
      content: string | null;
      pubDate: string | null;
      author: string | null;
      categories: string[];
    }>;
    metadata: {
      title: string | null;
      description: string | null;
      link: string | null;
      language: string | null;
      lastBuildDate: string | null;
    };
    etag: string | null;
  }>;
  processRssItemsWithLLM: (
    items: Array<{
      guid: string;
      title: string;
      link: string | null;
      content: string | null;
      pubDate: string | null;
      author: string | null;
      categories: string[];
    }>,
    config?: RssFeedConfig
  ) => Promise<
    Array<{
      guid: string;
      title: string;
      titleCn: string | null;
      link: string | null;
      content: string | null;
      contentCn: string | null;
      summary: string | null;
      pubDate: string | null;
      author: string | null;
      categories: string[];
    }>
  >;
  saveRssItems: (
    sourceId: string,
    jobId: string,
    items: Array<{
      guid: string;
      title: string;
      titleCn: string | null;
      link: string | null;
      content: string | null;
      contentCn: string | null;
      summary: string | null;
      pubDate: string | null;
      author: string | null;
      categories: string[];
    }>,
    feedMetadata: {
      title: string | null;
      description: string | null;
      link: string | null;
      language: string | null;
      lastBuildDate: string | null;
    },
    etag: string | null
  ) => Promise<{ savedCount: number; updatedCount: number }>;
  updateRssJobStatus: (
    jobId: string,
    status: 'COMPLETED' | 'FAILED' | 'CANCELLED',
    itemCount: number,
    errorMessage?: string
  ) => Promise<void>;
}

// ============================================
// Activity Proxies
// ============================================

const rssDailySyncActivities = proxyActivities<RssDailySyncActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '5m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '2s',
    backoffCoefficient: 2,
  },
});

const rssActivities = proxyActivities<RssWorkflowActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '10m',
  retry: {
    maximumAttempts: 3,
    initialInterval: '2s',
    backoffCoefficient: 2,
    nonRetryableErrorTypes: ['RSS_FETCH_ERROR', 'LLM_QUOTA_EXCEEDED'],
  },
});

// ============================================
// Workflow
// ============================================

/**
 * RSS Daily Sync Workflow
 *
 * Flow:
 * 1. Get all active RSS subscription sources
 * 2. For each source, fetch and process RSS feed
 * 3. Save results and record dashboard activity
 *
 * @param input - Workflow input
 * @returns Sync result with counts
 */
export async function rssDailySyncWorkflow(
  input: RssDailySyncInput = {}
): Promise<RssDailySyncOutput> {
  const { triggeredBy = 'schedule' } = input;

  try {
    // Step 1: Get all active RSS sources
    const sources = await rssDailySyncActivities.getActiveRssSources();

    if (sources.length === 0) {
      return {
        success: true,
        sourceCount: 0,
        totalItemCount: 0,
        successCount: 0,
        failureCount: 0,
      };
    }

    // Step 2: Process each source
    let totalItemCount = 0;
    let successCount = 0;
    let failureCount = 0;
    const errors: string[] = [];

    for (const source of sources) {
      try {
        // Create job for this source
        const { jobId, alreadyRunning } = await rssActivities.startRssFetchJob(
          source.id,
          source.userId
        );

        if (alreadyRunning) {
          // Skip if already running
          continue;
        }

        // Fetch RSS feed
        const feedResult = await rssActivities.fetchRssFeed(source.sourceUrl);

        if (feedResult.items.length === 0) {
          await rssActivities.updateRssJobStatus(jobId, 'COMPLETED', 0);
          successCount++;
          continue;
        }

        // Process items with LLM
        const processedItems = await rssActivities.processRssItemsWithLLM(
          feedResult.items.slice(0, source.config?.maxItems ?? 20),
          source.config ?? undefined
        );

        // Save to database
        const saveResult = await rssActivities.saveRssItems(
          source.id,
          jobId,
          processedItems,
          feedResult.metadata,
          feedResult.etag
        );

        const itemCount = saveResult.savedCount + saveResult.updatedCount;
        totalItemCount += itemCount;

        await rssActivities.updateRssJobStatus(jobId, 'COMPLETED', itemCount);
        successCount++;
      } catch (error) {
        failureCount++;
        const errorMessage = error instanceof Error ? error.message : String(error);
        errors.push(`${source.name}: ${errorMessage}`);
      }
    }

    // Step 3: Record dashboard activity
    await dashboardActivities.recordDashboardActivity({
      type: 'RSS_SYNC',
      status:
        failureCount === 0 ? 'SUCCESS' : failureCount === sources.length ? 'FAILED' : 'PARTIAL',
      title: `RSS 每日同步: ${successCount}/${sources.length} 成功`,
      summary: `同步了 ${totalItemCount} 篇文章`,
      itemCount: totalItemCount,
      contentType: 'rss',
      triggeredBy,
    });

    return {
      success: failureCount === 0,
      sourceCount: sources.length,
      totalItemCount,
      successCount,
      failureCount,
      error: errors.length > 0 ? errors.join('; ') : undefined,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Record failure
    await dashboardActivities.recordDashboardActivity({
      type: 'RSS_SYNC',
      status: 'FAILED',
      title: 'RSS 每日同步失败',
      summary: errorMessage,
      itemCount: 0,
      contentType: 'rss',
      triggeredBy,
      errorMessage,
    });

    return {
      success: false,
      sourceCount: 0,
      totalItemCount: 0,
      successCount: 0,
      failureCount: 0,
      error: errorMessage,
    };
  }
}
