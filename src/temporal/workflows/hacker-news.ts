/**
 * Hacker News Fetch Workflow
 * Feature: 005-hackernews-aggregator
 * Feature: 006-realtime-progress-stream
 *
 * Fetches top stories from HN, extracts content, generates summaries,
 * and publishes real-time progress events.
 */

import type {
  HNProgressEventType,
  HNProgressStepStatus,
  ProcessedHNStory,
  PublishProgressInput,
  StoryForRanking,
} from '../interfaces/hackerNews';
import { dashboardActivities, hnActivities } from '../shared/activity-proxies';

// ============================================
// Constants
// ============================================

/** Total progress steps for hnFetchWorkflow */
export const HN_TOTAL_STEPS = 7;

/** Step names in Chinese */
export const HN_STEP_NAMES = {
  STARTED: '任务启动',
  FETCHING_IDS: '获取文章列表',
  FETCHING_DETAILS: '获取文章详情',
  FETCHING_CONTENT: '抓取文章内容',
  GENERATING_SUMMARY: '生成摘要',
  RANKING: 'AI 排序',
  SAVING: '保存数据',
  COMPLETED: '任务完成',
  FAILED: '任务失败',
  CANCELLED: '任务取消',
} as const;

// ============================================
// Interfaces
// ============================================

/**
 * HN Fetch Workflow Input
 */
export interface HNFetchWorkflowInput {
  triggeredBy?: string;
  userId?: string; // For progress events (006-realtime-progress-stream)
}

/**
 * HN Fetch Workflow Output
 */
export interface HNFetchWorkflowOutput {
  success: boolean;
  jobId?: string;
  itemCount: number;
  error?: string;
  alreadyRunning?: boolean;
}

// ============================================
// Helper Functions
// ============================================

/**
 * Helper to publish progress event
 */
async function publishProgress(
  jobId: string,
  userId: string,
  type: HNProgressEventType,
  stepNumber: number,
  status: HNProgressStepStatus,
  message: string,
  detail?: PublishProgressInput['detail']
): Promise<void> {
  const stepName = HN_STEP_NAMES[type as keyof typeof HN_STEP_NAMES] ?? type;
  await hnActivities.publishProgress({
    jobId,
    userId,
    type,
    step: {
      name: stepName,
      current: stepNumber,
      total: HN_TOTAL_STEPS,
      status,
    },
    message,
    detail,
  });
}

// ============================================
// Workflows
// ============================================

/**
 * Hacker News Fetch Workflow
 * 005-hackernews-aggregator: Fetches top stories from HN, extracts content, generates summaries
 * 006-realtime-progress-stream: Publishes progress events at each step
 *
 * Flow:
 * 1. Start job (with race condition protection) - STARTED
 * 2. Fetch top story IDs from HN API - FETCHING_IDS
 * 3. Fetch story details for each ID - FETCHING_DETAILS
 * 4. Fetch article content for stories with URLs - FETCHING_CONTENT
 * 5. Generate summaries using LLM - GENERATING_SUMMARY
 * 6. Rank stories by relevance using LLM - RANKING
 * 7. Save top stories to database - SAVING
 * 8. Update job status - COMPLETED
 */
export async function hnFetchWorkflow(
  input: HNFetchWorkflowInput = {}
): Promise<HNFetchWorkflowOutput> {
  const { triggeredBy, userId = triggeredBy ?? 'system' } = input;
  let jobId: string | undefined;

  try {
    // Step 1: Start job with race condition protection
    const jobResult = await hnActivities.startFetchJob(triggeredBy);

    if (jobResult.alreadyRunning) {
      return {
        success: false,
        jobId: jobResult.jobId,
        itemCount: 0,
        alreadyRunning: true,
        error: 'A fetch job is already running',
      };
    }

    jobId = jobResult.jobId;

    // Publish STARTED event
    await publishProgress(jobId, userId, 'STARTED', 0, 'in_progress', '正在初始化抓取任务...');

    // Step 2: Fetch top story IDs
    await publishProgress(
      jobId,
      userId,
      'FETCHING_IDS',
      1,
      'in_progress',
      '正在获取 HN 热门文章列表...'
    );
    const storyIds = await hnActivities.fetchTopStoryIds();
    await publishProgress(
      jobId,
      userId,
      'FETCHING_IDS',
      1,
      'completed',
      `获取到 ${storyIds.length} 篇文章`
    );

    if (storyIds.length === 0) {
      await publishProgress(
        jobId,
        userId,
        'COMPLETED',
        HN_TOTAL_STEPS,
        'completed',
        '抓取完成！没有新文章'
      );
      await hnActivities.updateJobStatus(jobId, 'COMPLETED', 0);
      return {
        success: true,
        jobId,
        itemCount: 0,
      };
    }

    // Step 3: Fetch story details
    await publishProgress(
      jobId,
      userId,
      'FETCHING_DETAILS',
      2,
      'in_progress',
      `正在获取 ${storyIds.length} 篇文章的详情...`
    );
    const stories = await hnActivities.fetchStoryDetails(storyIds);
    await publishProgress(
      jobId,
      userId,
      'FETCHING_DETAILS',
      2,
      'completed',
      `成功获取 ${stories.length} 篇文章详情`
    );

    if (stories.length === 0) {
      await publishProgress(
        jobId,
        userId,
        'COMPLETED',
        HN_TOTAL_STEPS,
        'completed',
        '抓取完成！没有有效文章'
      );
      await hnActivities.updateJobStatus(jobId, 'COMPLETED', 0);
      return {
        success: true,
        jobId,
        itemCount: 0,
      };
    }

    // Step 4: Fetch article content for stories with URLs
    const urlsToFetch = stories.filter((s) => s.url).map((s) => ({ url: s.url!, storyId: s.id }));

    await publishProgress(
      jobId,
      userId,
      'FETCHING_CONTENT',
      3,
      'in_progress',
      `正在抓取 ${urlsToFetch.length} 篇文章内容...`
    );

    const contentMap = await hnActivities.fetchArticleContents(urlsToFetch);
    const contentSuccessCount = Object.values(contentMap).filter(Boolean).length;
    await publishProgress(
      jobId,
      userId,
      'FETCHING_CONTENT',
      3,
      'completed',
      `内容抓取完成：${contentSuccessCount}/${urlsToFetch.length} 成功`
    );

    // Step 5: Generate summaries
    await publishProgress(
      jobId,
      userId,
      'GENERATING_SUMMARY',
      4,
      'in_progress',
      `正在生成 ${stories.length} 篇文章的中文摘要...`
    );
    const storiesToSummarize = stories.map((s) => ({
      storyId: s.id,
      title: s.title,
      content: contentMap[s.id] ?? s.text ?? null,
    }));

    const summaryMap = await hnActivities.generateSummaries(storiesToSummarize);
    await publishProgress(
      jobId,
      userId,
      'GENERATING_SUMMARY',
      4,
      'completed',
      `摘要生成完成：${Object.keys(summaryMap).length} 篇`
    );

    // Step 6: Rank stories by relevance (use Chinese title and summary)
    await publishProgress(
      jobId,
      userId,
      'RANKING',
      5,
      'in_progress',
      '正在使用 AI 对文章进行排序...'
    );
    const storiesForRanking: StoryForRanking[] = stories.map((s) => ({
      id: s.id,
      title: summaryMap[s.id]?.title ?? s.title,
      summary: summaryMap[s.id]?.summary ?? s.title,
      hnScore: s.score,
    }));

    const rankedIds = await hnActivities.rankStoriesByRelevance(storiesForRanking);
    await publishProgress(
      jobId,
      userId,
      'RANKING',
      5,
      'completed',
      `排序完成：选出 ${rankedIds.length} 篇最有价值的文章`
    );

    // Step 7: Build processed stories with rankings
    const processedStories: ProcessedHNStory[] = [];
    const storyMap = new Map(stories.map((s) => [s.id, s]));

    for (let i = 0; i < rankedIds.length; i++) {
      const storyId = rankedIds[i];
      const story = storyMap.get(storyId!);
      if (!story) continue;

      const originalContent = contentMap[storyId!] ?? story.text ?? null;
      const chineseContent = summaryMap[storyId!];
      // Use Chinese title and summary if available
      const title = chineseContent?.title ?? story.title;
      const summary = chineseContent?.summary ?? null;
      // Use translated Chinese content if available, fallback to original
      const content = chineseContent?.translatedContent ?? originalContent;

      processedStories.push({
        hnStoryId: story.id,
        title, // Chinese title
        url: story.url ?? null,
        content, // Chinese content (translated) or original if translation failed
        summary, // Chinese summary
        hnScore: story.score,
        commentCount: story.descendants ?? 0,
        author: story.by,
        hnPublishedAt: new Date(story.time * 1000),
        hotRank: i + 1, // 1-based rank
        contentAvailable: content !== null && content.length > 0,
      });
    }

    // Step 8: Save stories to database
    await publishProgress(
      jobId,
      userId,
      'SAVING',
      6,
      'in_progress',
      `正在保存 ${processedStories.length} 篇文章到数据库...`
    );
    const saveResult = await hnActivities.saveStories(jobId, processedStories);
    const totalItems = saveResult.savedCount + saveResult.updatedCount;
    await publishProgress(
      jobId,
      userId,
      'SAVING',
      6,
      'completed',
      `保存完成：新增 ${saveResult.savedCount} 篇，更新 ${saveResult.updatedCount} 篇`
    );

    // Step 9: Update job status to completed
    await hnActivities.updateJobStatus(jobId, 'COMPLETED', totalItems);
    await publishProgress(
      jobId,
      userId,
      'COMPLETED',
      HN_TOTAL_STEPS,
      'completed',
      `抓取完成！共获取 ${totalItems} 篇文章`
    );

    // Record dashboard activity
    await dashboardActivities.recordDashboardActivity({
      type: 'HN_FETCH',
      status: 'SUCCESS',
      title: `抓取了 ${totalItems} 篇 Hacker News 热点`,
      summary: `成功获取并排名了 ${totalItems} 篇技术热点文章`,
      itemCount: totalItems,
      contentType: 'hacker_news',
      sourceJobId: jobId,
      sourceJobType: 'HNFetchJob',
      triggeredBy: triggeredBy ?? 'system',
    });

    return {
      success: true,
      jobId,
      itemCount: totalItems,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Publish FAILED event if we have a jobId and userId
    if (jobId) {
      try {
        await publishProgress(jobId, userId, 'FAILED', 0, 'failed', `抓取失败：${errorMessage}`);
        await hnActivities.updateJobStatus(jobId, 'FAILED', 0, errorMessage);

        // Record dashboard activity for failure
        await dashboardActivities.recordDashboardActivity({
          type: 'HN_FETCH',
          status: 'FAILED',
          title: 'Hacker News 抓取失败',
          summary: errorMessage,
          itemCount: 0,
          contentType: 'hacker_news',
          sourceJobId: jobId,
          sourceJobType: 'HNFetchJob',
          triggeredBy: triggeredBy ?? 'system',
          errorMessage,
        });
      } catch {
        // Ignore status update errors
      }
    }

    return {
      success: false,
      jobId,
      itemCount: 0,
      error: errorMessage,
    };
  }
}

/**
 * Cleanup Stale HN Jobs Workflow
 * Runs periodically to clean up jobs that have been running too long
 */
export async function cleanupStaleHNJobsWorkflow(): Promise<{ cleanedCount: number }> {
  const cleanedCount = await hnActivities.cleanupStaleJobs();
  return { cleanedCount };
}
