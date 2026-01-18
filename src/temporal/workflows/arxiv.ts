/**
 * arXiv Hot Papers Fetch Workflow
 * Extracted from workflows.ts for better code organization
 *
 * Feature: arXiv Weekly Hot Papers
 */

import type {
  ArxivFetchWorkflowParams,
  ArxivFetchWorkflowResult,
  ArxivProgressEventType,
  ArxivProgressStepStatus,
  ArxivPublishProgressInput,
  PaperForRanking,
  ProcessedArxivPaper,
} from '../interfaces/arxiv';
import { arxivActivities, dashboardActivities } from '../shared/activity-proxies';

// ============================================
// Constants
// ============================================

/**
 * Total progress steps for arxivFetchWorkflow
 */
export const ARXIV_TOTAL_STEPS = 6;

/**
 * Step names in Chinese for arXiv
 */
export const ARXIV_STEP_NAMES = {
  STARTED: '任务启动',
  FETCHING_LIST: '获取论文列表',
  FETCHING_DETAILS: '获取论文详情',
  GENERATING_SUMMARY: '生成摘要结论',
  RANKING: 'AI 热度排序',
  SAVING: '保存数据',
  COMPLETED: '任务完成',
  FAILED: '任务失败',
  CANCELLED: '任务取消',
} as const;

// ============================================
// Helper Functions
// ============================================

/**
 * Helper to publish arXiv progress event
 */
export async function publishArxivProgressEvent(
  jobId: string,
  userId: string,
  type: ArxivProgressEventType,
  stepNumber: number,
  status: ArxivProgressStepStatus,
  message: string,
  detail?: ArxivPublishProgressInput['detail']
): Promise<void> {
  const stepName = ARXIV_STEP_NAMES[type as keyof typeof ARXIV_STEP_NAMES] ?? type;
  await arxivActivities.publishArxivProgress({
    jobId,
    userId,
    type,
    step: {
      name: stepName,
      current: stepNumber,
      total: ARXIV_TOTAL_STEPS,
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
 * arXiv Hot Papers Fetch Workflow
 * Feature: arXiv Weekly Hot Papers
 *
 * Flow:
 * 1. Start job (with race condition protection) - STARTED
 * 2. Fetch paper list from arXiv API - FETCHING_LIST
 * 3. Generate summaries and conclusions using LLM - GENERATING_SUMMARY
 * 4. Rank papers by relevance using LLM - RANKING
 * 5. Save top papers to database - SAVING
 * 6. Update job status - COMPLETED
 */
export async function arxivFetchWorkflow(
  input: ArxivFetchWorkflowParams
): Promise<ArxivFetchWorkflowResult> {
  const { userId, categories } = input;
  const DEFAULT_CATEGORIES = ['cs.AI', 'cs.LG', 'cs.CL', 'cs.CV'];
  const categoriesToFetch = categories ?? DEFAULT_CATEGORIES;
  let jobId: string | undefined;

  try {
    // Step 1: Start job with race condition protection
    const jobResult = await arxivActivities.startArxivFetchJob(userId);

    if (jobResult.alreadyRunning) {
      return {
        success: false,
        jobId: jobResult.jobId,
        reason: 'already_running',
      };
    }

    jobId = jobResult.jobId;

    // Publish STARTED event
    await publishArxivProgressEvent(
      jobId,
      userId,
      'STARTED',
      0,
      'IN_PROGRESS',
      '正在初始化抓取任务...'
    );

    // Step 2: Fetch paper list from arXiv API
    await publishArxivProgressEvent(
      jobId,
      userId,
      'FETCHING_LIST',
      1,
      'IN_PROGRESS',
      `正在从 arXiv 获取论文列表（分类：${categoriesToFetch.join(', ')}）...`
    );
    const papers = await arxivActivities.fetchArxivPaperList(categoriesToFetch);
    await publishArxivProgressEvent(
      jobId,
      userId,
      'FETCHING_LIST',
      1,
      'COMPLETED',
      `获取到 ${papers.length} 篇论文`
    );

    if (papers.length === 0) {
      await publishArxivProgressEvent(
        jobId,
        userId,
        'COMPLETED',
        ARXIV_TOTAL_STEPS,
        'COMPLETED',
        '抓取完成！没有找到新论文'
      );
      await arxivActivities.updateArxivJobStatus(jobId, 'COMPLETED', 0);
      return {
        success: true,
        jobId,
        count: 0,
      };
    }

    // Step 3: Generate summaries and conclusions using LLM
    await publishArxivProgressEvent(
      jobId,
      userId,
      'GENERATING_SUMMARY',
      2,
      'IN_PROGRESS',
      `正在为 ${papers.length} 篇论文生成中文摘要和结论...`
    );
    const summaryMap = await arxivActivities.generatePaperSummaries(papers);
    await publishArxivProgressEvent(
      jobId,
      userId,
      'GENERATING_SUMMARY',
      2,
      'COMPLETED',
      `摘要生成完成：${Object.keys(summaryMap).length} 篇`
    );

    // Step 4: Rank papers by relevance using LLM
    await publishArxivProgressEvent(
      jobId,
      userId,
      'RANKING',
      3,
      'IN_PROGRESS',
      '正在使用 AI 对论文进行热度排序...'
    );

    const papersForRanking: PaperForRanking[] = papers.map((p) => ({
      arxivId: p.id,
      title: summaryMap[p.id]?.titleCn ?? p.title,
      abstract: summaryMap[p.id]?.abstractCn ?? p.abstract,
      categories: p.categories,
    }));

    const rankedIds = await arxivActivities.rankPapersByRelevance(papersForRanking);
    await publishArxivProgressEvent(
      jobId,
      userId,
      'RANKING',
      3,
      'COMPLETED',
      `排序完成：选出 ${rankedIds.length} 篇最有价值的论文`
    );

    // Step 5: Build processed papers with rankings
    const paperMap = new Map(papers.map((p) => [p.id, p]));
    const processedPapers: ProcessedArxivPaper[] = [];

    for (let i = 0; i < rankedIds.length; i++) {
      const arxivId = rankedIds[i];
      const paper = paperMap.get(arxivId!);
      if (!paper) continue;

      const summaryInfo = summaryMap[arxivId!];

      processedPapers.push({
        arxivId: paper.id,
        title: paper.title,
        titleCn: summaryInfo?.titleCn ?? null,
        authors: paper.authors,
        abstract: paper.abstract,
        abstractCn: summaryInfo?.abstractCn ?? null,
        conclusions: summaryInfo?.conclusions ?? null,
        categories: paper.categories,
        pdfUrl: paper.pdfUrl,
        arxivUrl: paper.arxivUrl,
        publishedAt: new Date(paper.published),
        hotRank: i + 1, // 1-based rank
      });
    }

    // Step 6: Save papers to database
    await publishArxivProgressEvent(
      jobId,
      userId,
      'SAVING',
      4,
      'IN_PROGRESS',
      `正在保存 ${processedPapers.length} 篇论文到数据库...`
    );
    const saveResult = await arxivActivities.saveArxivPapers(jobId, processedPapers);
    const totalItems = saveResult.savedCount + saveResult.updatedCount;
    await publishArxivProgressEvent(
      jobId,
      userId,
      'SAVING',
      4,
      'COMPLETED',
      `保存完成：新增 ${saveResult.savedCount} 篇，更新 ${saveResult.updatedCount} 篇`
    );

    // Step 7: Update job status to completed
    await arxivActivities.updateArxivJobStatus(jobId, 'COMPLETED', totalItems);
    await publishArxivProgressEvent(
      jobId,
      userId,
      'COMPLETED',
      ARXIV_TOTAL_STEPS,
      'COMPLETED',
      `抓取完成！共获取 ${totalItems} 篇论文`
    );

    // Record dashboard activity
    await dashboardActivities.recordDashboardActivity({
      type: 'ARXIV_FETCH',
      status: 'SUCCESS',
      title: `抓取了 ${totalItems} 篇 arXiv 论文`,
      summary: `成功获取并排名了 ${totalItems} 篇热门论文（${categoriesToFetch.join(', ')}）`,
      itemCount: totalItems,
      contentType: 'arxiv',
      sourceJobId: jobId,
      sourceJobType: 'ArxivFetchJob',
      triggeredBy: userId ?? 'system',
    });

    return {
      success: true,
      jobId,
      count: totalItems,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Publish FAILED event if we have a jobId
    if (jobId) {
      try {
        await publishArxivProgressEvent(
          jobId,
          userId,
          'FAILED',
          0,
          'FAILED',
          `抓取失败：${errorMessage}`
        );
        await arxivActivities.updateArxivJobStatus(jobId, 'FAILED', 0, errorMessage);

        // Record dashboard activity for failure
        await dashboardActivities.recordDashboardActivity({
          type: 'ARXIV_FETCH',
          status: 'FAILED',
          title: 'arXiv 论文抓取失败',
          summary: errorMessage,
          itemCount: 0,
          contentType: 'arxiv',
          sourceJobId: jobId,
          sourceJobType: 'ArxivFetchJob',
          triggeredBy: userId ?? 'system',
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
