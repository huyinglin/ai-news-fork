/**
 * GitHub Trending Fetch Workflows
 * Feature: 007-github-trending
 *
 * Extracted from workflows.ts
 *
 * Workflows:
 * - trendingFetchWorkflow: Main workflow for fetching GitHub trending data
 * - cleanupStaleTrendingJobsWorkflow: Cleanup workflow for stale jobs
 *
 * Flow:
 * 1. Start job (with race condition protection) - STARTED
 * 2. Fetch trending repos - FETCHING_REPOS
 * 3. Fetch trending developers - FETCHING_DEVELOPERS
 * 4. Generate Chinese intros using LLM - GENERATING_INTRO
 * 5. Fetch language statistics - FETCHING_LANGUAGES
 * 6. Save to database - SAVING
 * 7. Update job status - COMPLETED
 *
 * Supports graceful cancellation via cancelTrendingSignal (T021)
 */

import { defineSignal, setHandler } from '@temporalio/workflow';
import type {
  PublishTrendingProgressInput,
  TrendingFetchParams,
  TrendingFetchResult,
  TrendingProgressEventType,
  TrendingProgressStepStatus,
} from '../interfaces/trending';
import { dashboardActivities, trendingActivities } from '../shared/activity-proxies';

// ============================================
// Constants
// ============================================

/** Total progress steps for trendingFetchWorkflow */
export const TRENDING_TOTAL_STEPS = 6;

/** Step names in Chinese for Trending */
export const TRENDING_STEP_NAMES = {
  STARTED: '任务启动',
  FETCHING_REPOS: '获取热门仓库',
  FETCHING_DEVELOPERS: '获取热门开发者',
  GENERATING_INTRO: '生成中文介绍',
  FETCHING_LANGUAGES: '获取语言统计',
  SAVING: '保存数据',
  COMPLETED: '任务完成',
  FAILED: '任务失败',
  CANCELLED: '任务取消',
} as const;

// ============================================
// Signals
// ============================================

/** Cancel signal for Trending workflow (T021) */
export const cancelTrendingSignal = defineSignal('cancelTrending');

// ============================================
// Helper Functions
// ============================================

/**
 * Helper to publish Trending progress event
 */
export async function publishTrendingProgressEvent(
  jobId: string,
  userId: string,
  type: TrendingProgressEventType,
  stepNumber: number,
  status: TrendingProgressStepStatus,
  message: string,
  detail?: PublishTrendingProgressInput['detail']
): Promise<void> {
  const stepName = TRENDING_STEP_NAMES[type as keyof typeof TRENDING_STEP_NAMES] ?? type;
  await trendingActivities.publishTrendingProgress({
    jobId,
    userId,
    type,
    step: {
      name: stepName,
      current: stepNumber,
      total: TRENDING_TOTAL_STEPS,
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
 * GitHub Trending Fetch Workflow
 * Feature: 007-github-trending
 *
 * Flow:
 * 1. Start job (with race condition protection) - STARTED
 * 2. Fetch trending repos - FETCHING_REPOS
 * 3. Fetch trending developers - FETCHING_DEVELOPERS
 * 4. Generate Chinese intros using LLM - GENERATING_INTRO
 * 5. Fetch language statistics - FETCHING_LANGUAGES
 * 6. Save to database - SAVING
 * 7. Update job status - COMPLETED
 *
 * Supports graceful cancellation via cancelTrendingSignal (T021)
 */
export async function trendingFetchWorkflow(
  input: TrendingFetchParams
): Promise<TrendingFetchResult> {
  const { dateRange, programmingLanguage, spokenLanguage, triggeredBy } = input;
  const userId = triggeredBy ?? 'system';
  let jobId: string | undefined;

  // T021: Cancellation flag
  let isCancelled = false;

  // T021: Set up cancel signal handler
  setHandler(cancelTrendingSignal, () => {
    isCancelled = true;
  });

  // T021: Helper to check cancellation and handle gracefully
  async function checkCancellation(): Promise<boolean> {
    if (isCancelled && jobId) {
      await publishTrendingProgressEvent(
        jobId,
        userId,
        'CANCELLED',
        0,
        'FAILED',
        '任务已被用户取消'
      );
      await trendingActivities.updateTrendingJobStatus(jobId, 'FAILED', 0, 0, 'Cancelled by user');
      return true;
    }
    return false;
  }

  try {
    // Step 1: Start job with race condition protection
    const jobResult = await trendingActivities.startTrendingFetchJob(dateRange, triggeredBy);

    if (jobResult.alreadyRunning) {
      return {
        success: false,
        jobId: jobResult.jobId,
        reason: 'already_running',
      };
    }

    jobId = jobResult.jobId;

    // Publish STARTED event
    await publishTrendingProgressEvent(
      jobId,
      userId,
      'STARTED',
      0,
      'IN_PROGRESS',
      '正在初始化抓取任务...'
    );

    // T021: Check cancellation after job start
    if (await checkCancellation()) {
      return { success: false, jobId, reason: 'cancelled' };
    }

    // Step 2: Fetch trending repos
    await publishTrendingProgressEvent(
      jobId,
      userId,
      'FETCHING_REPOS',
      1,
      'IN_PROGRESS',
      `正在获取 GitHub 热门仓库（${dateRange}）...`
    );
    const repos = await trendingActivities.fetchTrendingRepos(
      dateRange,
      programmingLanguage,
      spokenLanguage
    );
    await publishTrendingProgressEvent(
      jobId,
      userId,
      'FETCHING_REPOS',
      1,
      'COMPLETED',
      `获取到 ${repos.length} 个热门仓库`
    );

    // T021: Check cancellation after fetching repos
    if (await checkCancellation()) {
      return { success: false, jobId, reason: 'cancelled' };
    }

    // Step 3: Fetch trending developers
    await publishTrendingProgressEvent(
      jobId,
      userId,
      'FETCHING_DEVELOPERS',
      2,
      'IN_PROGRESS',
      `正在获取 GitHub 热门开发者...`
    );
    const developers = await trendingActivities.fetchTrendingDevelopers(
      dateRange,
      programmingLanguage,
      spokenLanguage
    );
    await publishTrendingProgressEvent(
      jobId,
      userId,
      'FETCHING_DEVELOPERS',
      2,
      'COMPLETED',
      `获取到 ${developers.length} 位热门开发者`
    );

    // T021: Check cancellation after fetching developers
    if (await checkCancellation()) {
      return { success: false, jobId, reason: 'cancelled' };
    }

    // Step 4: Generate Chinese intros using LLM
    await publishTrendingProgressEvent(
      jobId,
      userId,
      'GENERATING_INTRO',
      3,
      'IN_PROGRESS',
      `正在为 ${repos.length} 个仓库和 ${developers.length} 位开发者生成中文介绍...`
    );
    const reposWithIntros = await trendingActivities.generateRepoIntrosBatch(repos);
    const enrichedDevs = await trendingActivities.generateDeveloperIntrosBatch(developers);
    const repoIntroCount = reposWithIntros.filter((r) => r.descriptionCn).length;
    const devIntroCount = enrichedDevs.filter((d) => d.introCn).length;
    await publishTrendingProgressEvent(
      jobId,
      userId,
      'GENERATING_INTRO',
      3,
      'COMPLETED',
      `中文介绍生成完成：仓库 ${repoIntroCount}/${repos.length}，开发者 ${devIntroCount}/${developers.length}`
    );

    // T021: Check cancellation after generating intros
    if (await checkCancellation()) {
      return { success: false, jobId, reason: 'cancelled' };
    }

    // Step 5: Fetch language statistics from GitHub API
    await publishTrendingProgressEvent(
      jobId,
      userId,
      'FETCHING_LANGUAGES' as TrendingProgressEventType,
      4,
      'IN_PROGRESS',
      `正在获取 ${reposWithIntros.length} 个仓库的语言统计...`
    );
    const enrichedRepos = await trendingActivities.enrichReposWithLanguages(reposWithIntros);
    const langCount = enrichedRepos.filter((r) => r.languages && r.languages.length > 0).length;
    await publishTrendingProgressEvent(
      jobId,
      userId,
      'FETCHING_LANGUAGES' as TrendingProgressEventType,
      4,
      'COMPLETED',
      `语言统计获取完成：${langCount}/${reposWithIntros.length} 个仓库`
    );

    // T021: Check cancellation after fetching languages
    if (await checkCancellation()) {
      return { success: false, jobId, reason: 'cancelled' };
    }

    // Step 6: Save to database
    await publishTrendingProgressEvent(
      jobId,
      userId,
      'SAVING',
      5,
      'IN_PROGRESS',
      '正在保存数据到数据库...'
    );
    const saveResult = await trendingActivities.saveTrendingData(
      jobId,
      dateRange,
      enrichedRepos,
      enrichedDevs
    );
    await publishTrendingProgressEvent(
      jobId,
      userId,
      'SAVING',
      5,
      'COMPLETED',
      `保存完成：${saveResult.repoCount} 个仓库，${saveResult.devCount} 位开发者`
    );

    // Step 7: Update job status
    await trendingActivities.updateTrendingJobStatus(
      jobId,
      'COMPLETED',
      saveResult.repoCount,
      saveResult.devCount
    );
    await publishTrendingProgressEvent(
      jobId,
      userId,
      'COMPLETED',
      TRENDING_TOTAL_STEPS,
      'COMPLETED',
      `抓取完成！共获取 ${saveResult.repoCount} 个仓库和 ${saveResult.devCount} 位开发者`
    );

    // Record dashboard activity
    await dashboardActivities.recordDashboardActivity({
      type: 'TRENDING_FETCH',
      status: 'SUCCESS',
      title: `获取了 ${saveResult.repoCount} 个热门仓库`,
      summary: `成功获取 ${saveResult.repoCount} 个仓库和 ${saveResult.devCount} 位开发者（${dateRange}）`,
      itemCount: saveResult.repoCount + saveResult.devCount,
      contentType: 'trending',
      sourceJobId: jobId,
      sourceJobType: 'TrendingFetchJob',
      triggeredBy: triggeredBy ?? 'system',
    });

    return {
      success: true,
      jobId,
      repoCount: saveResult.repoCount,
      devCount: saveResult.devCount,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Publish FAILED event if we have a jobId
    if (jobId) {
      try {
        await publishTrendingProgressEvent(
          jobId,
          userId,
          'FAILED',
          0,
          'FAILED',
          `抓取失败：${errorMessage}`
        );
        await trendingActivities.updateTrendingJobStatus(jobId, 'FAILED', 0, 0, errorMessage);

        // Record dashboard activity for failure
        await dashboardActivities.recordDashboardActivity({
          type: 'TRENDING_FETCH',
          status: 'FAILED',
          title: 'GitHub Trending 抓取失败',
          summary: errorMessage,
          itemCount: 0,
          contentType: 'trending',
          sourceJobId: jobId,
          sourceJobType: 'TrendingFetchJob',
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
      errorMessage,
    };
  }
}

/**
 * Cleanup Stale Trending Jobs Workflow
 * Runs periodically to clean up jobs that have been running too long
 */
export async function cleanupStaleTrendingJobsWorkflow(): Promise<{ cleanedCount: number }> {
  const cleanedCount = await trendingActivities.cleanupStaleTrendingJobs();
  return { cleanedCount };
}
