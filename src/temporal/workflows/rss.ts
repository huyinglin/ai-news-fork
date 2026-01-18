/**
 * RSS Feed Fetch Workflow
 *
 * Feature: Unified Subscription Management - RSS Support
 *
 * Flow:
 * 1. Start job - STARTED
 * 2. Fetch RSS feed - FETCHING_FEED
 * 3. Parse items - PARSING_ITEMS
 * 4. Extract content (optional) - EXTRACTING_CONTENT
 * 5. LLM processing (translate/summarize) - PROCESSING_LLM
 * 6. Save to database - SAVING
 * 7. Complete - COMPLETED
 */

import { proxyActivities } from '@temporalio/workflow';
import type {
  FetchRssFeedResult,
  ProcessedRssItem,
  RssFeedConfig,
  RssFeedItemFromAPI,
  RssFeedMetadata,
  RssFetchWorkflowParams,
  RssFetchWorkflowResult,
  RssProgressEventType,
  RssProgressStepStatus,
  RssPublishProgressInput,
  SaveRssItemsResult,
  StartRssFetchJobResult,
} from '../interfaces/rss';
import { RSS_STEP_NAMES } from '../interfaces/rss';
import { dashboardActivities } from '../shared/activity-proxies';

// ============================================
// Constants
// ============================================

export const RSS_TOTAL_STEPS = 5;

// ============================================
// Activity Interface
// ============================================

interface RssActivities {
  startRssFetchJob: (sourceId: string, userId: string) => Promise<StartRssFetchJobResult>;
  fetchRssFeed: (
    feedUrl: string,
    etag?: string,
    lastModified?: string
  ) => Promise<FetchRssFeedResult>;
  extractArticleContent: (url: string, selector?: string) => Promise<string | null>;
  processRssItemsWithLLM: (
    items: RssFeedItemFromAPI[],
    config?: RssFeedConfig
  ) => Promise<ProcessedRssItem[]>;
  saveRssItems: (
    sourceId: string,
    jobId: string,
    items: ProcessedRssItem[],
    feedMetadata: RssFeedMetadata,
    etag: string | null
  ) => Promise<SaveRssItemsResult>;
  updateRssJobStatus: (
    jobId: string,
    status: 'COMPLETED' | 'FAILED' | 'CANCELLED',
    itemCount: number,
    errorMessage?: string
  ) => Promise<void>;
  publishRssProgress: (input: RssPublishProgressInput) => Promise<void>;
}

// ============================================
// Activity Proxy
// ============================================

const rssActivities = proxyActivities<RssActivities>({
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
// Helper Functions
// ============================================

/**
 * Helper to publish RSS progress event
 */
async function publishRssProgressEvent(
  jobId: string,
  sourceId: string,
  userId: string,
  type: RssProgressEventType,
  stepNumber: number,
  status: RssProgressStepStatus,
  message: string,
  detail?: RssPublishProgressInput['detail']
): Promise<void> {
  const stepName = RSS_STEP_NAMES[type as keyof typeof RSS_STEP_NAMES] ?? type;
  await rssActivities.publishRssProgress({
    jobId,
    sourceId,
    userId,
    type,
    step: {
      name: stepName,
      current: stepNumber,
      total: RSS_TOTAL_STEPS,
      status,
    },
    message,
    detail,
  });
}

// ============================================
// Workflow
// ============================================

/**
 * RSS Feed Fetch Workflow
 *
 * Fetches RSS feed, processes items with LLM, and saves to database.
 */
export async function rssFetchWorkflow(
  params: RssFetchWorkflowParams
): Promise<RssFetchWorkflowResult> {
  const { sourceId, jobId, userId, sourceUrl, config } = params;

  try {
    // Step 1: Publish STARTED event
    await publishRssProgressEvent(
      jobId,
      sourceId,
      userId,
      'STARTED',
      0,
      'IN_PROGRESS',
      '正在初始化 RSS 抓取任务...'
    );

    // Step 2: Fetch RSS feed
    await publishRssProgressEvent(
      jobId,
      sourceId,
      userId,
      'FETCHING_FEED',
      1,
      'IN_PROGRESS',
      `正在获取 RSS 源: ${sourceUrl}`
    );

    const feedResult = await rssActivities.fetchRssFeed(sourceUrl);

    if (feedResult.items.length === 0) {
      await publishRssProgressEvent(
        jobId,
        sourceId,
        userId,
        'COMPLETED',
        RSS_TOTAL_STEPS,
        'COMPLETED',
        '抓取完成！没有新内容'
      );
      await rssActivities.updateRssJobStatus(jobId, 'COMPLETED', 0);
      return {
        success: true,
        jobId,
        itemCount: 0,
        reason: 'no_new_items',
      };
    }

    await publishRssProgressEvent(
      jobId,
      sourceId,
      userId,
      'FETCHING_FEED',
      1,
      'COMPLETED',
      `获取到 ${feedResult.items.length} 篇文章`
    );

    // Step 3: Parse items (already done in fetch)
    await publishRssProgressEvent(
      jobId,
      sourceId,
      userId,
      'PARSING_ITEMS',
      2,
      'COMPLETED',
      `解析完成: ${feedResult.items.length} 篇文章`
    );

    // Step 4: Extract full content (optional)
    let itemsWithContent = feedResult.items;
    if (config?.contentSelector) {
      await publishRssProgressEvent(
        jobId,
        sourceId,
        userId,
        'EXTRACTING_CONTENT',
        3,
        'IN_PROGRESS',
        '正在提取文章全文...'
      );

      const enrichedItems = await Promise.all(
        feedResult.items.slice(0, config.maxItems ?? 20).map(async (item) => {
          if (item.link) {
            const fullContent = await rssActivities.extractArticleContent(
              item.link,
              config.contentSelector
            );
            if (fullContent) {
              return { ...item, content: fullContent };
            }
          }
          return item;
        })
      );

      itemsWithContent = enrichedItems;

      await publishRssProgressEvent(
        jobId,
        sourceId,
        userId,
        'EXTRACTING_CONTENT',
        3,
        'COMPLETED',
        '全文提取完成'
      );
    }

    // Step 5: LLM processing (translate/summarize)
    await publishRssProgressEvent(
      jobId,
      sourceId,
      userId,
      'PROCESSING_LLM',
      4,
      'IN_PROGRESS',
      '正在进行 AI 翻译和摘要...'
    );

    const processedItems = await rssActivities.processRssItemsWithLLM(
      itemsWithContent.slice(0, config?.maxItems ?? 20),
      config
    );

    await publishRssProgressEvent(
      jobId,
      sourceId,
      userId,
      'PROCESSING_LLM',
      4,
      'COMPLETED',
      `AI 处理完成: ${processedItems.length} 篇文章`
    );

    // Step 6: Save to database
    await publishRssProgressEvent(
      jobId,
      sourceId,
      userId,
      'SAVING',
      5,
      'IN_PROGRESS',
      '正在保存到数据库...'
    );

    const saveResult = await rssActivities.saveRssItems(
      sourceId,
      jobId,
      processedItems,
      feedResult.metadata,
      feedResult.etag
    );

    await publishRssProgressEvent(
      jobId,
      sourceId,
      userId,
      'SAVING',
      5,
      'COMPLETED',
      `保存完成: 新增 ${saveResult.savedCount} 篇, 更新 ${saveResult.updatedCount} 篇`
    );

    // Step 7: Complete
    const totalItems = saveResult.savedCount + saveResult.updatedCount;
    await rssActivities.updateRssJobStatus(jobId, 'COMPLETED', totalItems);

    await publishRssProgressEvent(
      jobId,
      sourceId,
      userId,
      'COMPLETED',
      RSS_TOTAL_STEPS,
      'COMPLETED',
      `抓取完成！共处理 ${totalItems} 篇文章`
    );

    // Record dashboard activity
    await dashboardActivities.recordDashboardActivity({
      type: 'RSS_SYNC',
      status: 'SUCCESS',
      title: `同步了 ${totalItems} 篇 RSS 文章`,
      summary: `成功同步 ${sourceUrl}`,
      itemCount: totalItems,
      contentType: 'rss',
      sourceJobId: jobId,
      sourceJobType: 'SourceSyncJob',
      triggeredBy: userId ?? 'system',
    });

    return {
      success: true,
      jobId,
      itemCount: totalItems,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    await publishRssProgressEvent(
      jobId,
      sourceId,
      userId,
      'FAILED',
      0,
      'FAILED',
      `抓取失败: ${errorMessage}`,
      { error: errorMessage }
    );

    await rssActivities.updateRssJobStatus(jobId, 'FAILED', 0, errorMessage);

    // Record dashboard activity for failure
    await dashboardActivities.recordDashboardActivity({
      type: 'RSS_SYNC',
      status: 'FAILED',
      title: 'RSS 同步失败',
      summary: errorMessage,
      itemCount: 0,
      contentType: 'rss',
      sourceJobId: jobId,
      sourceJobType: 'SourceSyncJob',
      triggeredBy: userId ?? 'system',
      errorMessage,
    });

    return {
      success: false,
      jobId,
      itemCount: 0,
      errorMessage,
    };
  }
}
