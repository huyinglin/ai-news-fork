/**
 * arXiv Activities
 *
 * Implements core data fetching and LLM processing activities for arXiv papers
 */

import { XMLParser } from 'fast-xml-parser';
import { db } from '~/server/db';
import {
  ARXIV_API_BASE,
  ARXIV_CONSTANTS,
  ArxivAPIError,
  type ArxivJobStatusInfo,
  type ArxivPaperFromAPI,
  type ArxivPublishProgressInput,
  ArxivQuotaExceededError,
  type PaperForRanking,
  type ProcessedArxivPaper,
  type SavePapersResult,
  type StartArxivFetchJobResult,
} from '~/temporal/interfaces/arxiv';

// ============================================
// Constants
// ============================================

const DASHSCOPE_API_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';

// ============================================
// Activity 1: fetchArxivPaperList
// ============================================

/**
 * Parse arXiv API XML response
 */
function parseArxivResponse(xml: string): ArxivPaperFromAPI[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
  });

  const result = parser.parse(xml);
  const feed = result.feed;

  if (!feed || !feed.entry) {
    return [];
  }

  // Ensure entry is always an array
  const entries = Array.isArray(feed.entry) ? feed.entry : [feed.entry];

  return entries.map((entry: Record<string, unknown>) => {
    // Extract arXiv ID from the id URL
    const idUrl = entry.id as string;
    const arxivId = idUrl.split('/abs/')[1]?.replace(/v\d+$/, '') || idUrl;

    // Parse authors (can be single or array)
    const authorData = entry.author;
    const authors: string[] = [];
    if (Array.isArray(authorData)) {
      for (const a of authorData) {
        if (typeof a === 'object' && a !== null && 'name' in a) {
          authors.push(a.name as string);
        }
      }
    } else if (typeof authorData === 'object' && authorData !== null && 'name' in authorData) {
      authors.push((authorData as { name: string }).name);
    }

    // Parse categories
    const categoryData = entry.category;
    const categories: string[] = [];
    if (Array.isArray(categoryData)) {
      for (const c of categoryData) {
        if (typeof c === 'object' && c !== null && '@_term' in c) {
          categories.push(c['@_term'] as string);
        }
      }
    } else if (
      typeof categoryData === 'object' &&
      categoryData !== null &&
      '@_term' in categoryData
    ) {
      categories.push((categoryData as { '@_term': string })['@_term']);
    }

    // Find PDF link
    const links = Array.isArray(entry.link) ? entry.link : [entry.link];
    let pdfUrl = '';
    for (const link of links) {
      if (
        typeof link === 'object' &&
        link !== null &&
        '@_title' in link &&
        link['@_title'] === 'pdf'
      ) {
        pdfUrl = link['@_href'] as string;
        break;
      }
    }
    if (!pdfUrl) {
      pdfUrl = `https://arxiv.org/pdf/${arxivId}.pdf`;
    }

    return {
      id: arxivId,
      title: (entry.title as string).replace(/\s+/g, ' ').trim(),
      authors,
      abstract: (entry.summary as string).replace(/\s+/g, ' ').trim(),
      categories,
      published: entry.published as string,
      updated: entry.updated as string,
      pdfUrl,
      arxivUrl: `https://arxiv.org/abs/${arxivId}`,
    };
  });
}

/**
 * Fetch paper list from arXiv API
 * @param categories - arXiv categories to search
 * @returns Array of papers
 */
export async function fetchArxivPaperList(
  categories: string[] = [...ARXIV_CONSTANTS.DEFAULT_CATEGORIES]
): Promise<ArxivPaperFromAPI[]> {
  // Build search query for multiple categories
  // Note: arXiv API expects space-separated OR conditions, which are represented as + in URLs
  // We construct the URL manually to avoid URLSearchParams double-encoding the + signs
  const categoryQuery = categories.map((cat) => `cat:${cat}`).join(' OR ');
  const encodedQuery = encodeURIComponent(categoryQuery);

  // Calculate date range (last 7 days)
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - ARXIV_CONSTANTS.DAYS_TO_LOOK_BACK);

  // Construct URL manually to preserve proper encoding
  const url = `${ARXIV_API_BASE}?search_query=${encodedQuery}&start=0&max_results=${ARXIV_CONSTANTS.PAPERS_TO_FETCH}&sortBy=submittedDate&sortOrder=descending`;
  console.log(`[arXiv] Fetching papers from: ${url}`);

  const response = await fetch(url, {
    signal: AbortSignal.timeout(30000),
    headers: {
      'User-Agent': 'GithubSentinel/1.0 (https://github.com/sentinel)',
    },
  });

  if (!response.ok) {
    throw new ArxivAPIError(`arXiv API error: ${response.status}`);
  }

  const xml = await response.text();
  const papers = parseArxivResponse(xml);

  console.log(`[arXiv] Fetched ${papers.length} papers`);
  return papers;
}

// ============================================
// Activity 2: generatePaperSummary
// ============================================

/**
 * Generate Chinese title, abstract and conclusions for a paper using LLM
 */
export async function generatePaperSummary(
  title: string,
  abstract: string
): Promise<{ titleCn: string; abstractCn: string; conclusions: string }> {
  const apiKey = process.env.DASHSCOPE_API_KEY;

  // Fallback if no API key
  if (!apiKey) {
    return {
      titleCn: title,
      abstractCn: abstract.slice(0, 300) + '...',
      conclusions: '',
    };
  }

  try {
    const response = await fetch(DASHSCOPE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'qwen-plus',
        messages: [
          {
            role: 'system',
            content: `你是一位 AI 研究员，擅长分析和总结学术论文。请完成以下任务：

1. 将英文论文标题翻译成准确的中文标题
2. 用中文总结论文摘要（150字以内，突出核心贡献）
3. 提取重要结论（3-5 条要点，每条 50 字以内）

请严格按以下 JSON 格式返回（不要添加任何其他内容）：
{
  "titleCn": "中文标题",
  "abstractCn": "中文摘要总结",
  "conclusions": "1. 第一条结论\\n2. 第二条结论\\n3. 第三条结论"
}`,
          },
          {
            role: 'user',
            content: `论文标题：${title}\n\n论文摘要：${abstract}`,
          },
        ],
        temperature: 0.3,
        max_tokens: 1000,
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      console.error(`[arXiv] LLM API error: ${response.status}`);
      return {
        titleCn: title,
        abstractCn: abstract.slice(0, 300) + '...',
        conclusions: '',
      };
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const resultText = data.choices?.[0]?.message?.content;
    if (resultText) {
      try {
        // Try to parse JSON response
        const jsonMatch = resultText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as {
            titleCn?: string;
            abstractCn?: string;
            conclusions?: string;
          };
          return {
            titleCn: parsed.titleCn || title,
            abstractCn: parsed.abstractCn || abstract.slice(0, 300) + '...',
            conclusions: parsed.conclusions || '',
          };
        }
      } catch {
        console.error('[arXiv] Failed to parse LLM response as JSON');
      }
    }

    return {
      titleCn: title,
      abstractCn: abstract.slice(0, 300) + '...',
      conclusions: '',
    };
  } catch (error) {
    console.error(`[arXiv] LLM error: ${error instanceof Error ? error.message : 'Unknown'}`);
    return {
      titleCn: title,
      abstractCn: abstract.slice(0, 300) + '...',
      conclusions: '',
    };
  }
}

/**
 * Batch generate summaries for papers
 */
export async function generatePaperSummaries(
  papers: ArxivPaperFromAPI[]
): Promise<Record<string, { titleCn: string; abstractCn: string; conclusions: string }>> {
  const results: Record<string, { titleCn: string; abstractCn: string; conclusions: string }> = {};

  console.log(`[arXiv] Generating summaries for ${papers.length} papers...`);

  for (let i = 0; i < papers.length; i++) {
    const paper = papers[i]!;
    console.log(`[arXiv] Processing ${i + 1}/${papers.length}: ${paper.id}`);

    const summary = await generatePaperSummary(paper.title, paper.abstract);
    results[paper.id] = summary;

    // Rate limit delay
    if (i < papers.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  console.log(`[arXiv] Completed generating summaries`);
  return results;
}

// ============================================
// Activity 3: rankPapersByRelevance
// ============================================

/**
 * Parse LLM ranking response
 */
function parseRankingResponse(response: string, paperIds: string[]): string[] | null {
  // Strategy 1: Direct JSON parse
  try {
    const parsed = JSON.parse(response);
    if (Array.isArray(parsed) && parsed.every((id) => typeof id === 'string')) {
      return parsed;
    }
    if (parsed.ranking && Array.isArray(parsed.ranking)) {
      return parsed.ranking;
    }
  } catch {
    // Continue to fallback strategies
  }

  // Strategy 2: Extract JSON array with regex
  const arrayMatch = response.match(/\[[\s\S]*?\]/);
  if (arrayMatch) {
    try {
      const parsed = JSON.parse(arrayMatch[0]);
      if (Array.isArray(parsed)) {
        return parsed.map(String);
      }
    } catch {
      // Continue to next strategy
    }
  }

  // Strategy 3: Extract IDs that look like arXiv IDs
  const idMatches = response.match(/\d{4}\.\d{4,5}/g);
  if (idMatches && idMatches.length >= 5) {
    return idMatches.filter((id) => paperIds.includes(id));
  }

  return null;
}

/**
 * Rank papers by relevance using LLM
 */
export async function rankPapersByRelevance(papers: PaperForRanking[]): Promise<string[]> {
  const apiKey = process.env.DASHSCOPE_API_KEY;

  // Fallback: return papers in original order
  const fallbackRanking = papers.slice(0, ARXIV_CONSTANTS.PAPERS_TO_SAVE).map((p) => p.arxivId);

  if (!apiKey || papers.length === 0) {
    return fallbackRanking;
  }

  try {
    const papersText = papers
      .map(
        (p, i) =>
          `${i + 1}. [${p.arxivId}] ${p.title}\n   分类: ${p.categories.join(', ')}\n   摘要: ${p.abstract.slice(0, 200)}...`
      )
      .join('\n\n');

    const response = await fetch(DASHSCOPE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'qwen-plus',
        messages: [
          {
            role: 'system',
            content: `你是 AI 领域的研究专家。请根据以下标准评估论文的重要性：

- 创新性 (30%): 方法或理论的新颖程度
- 影响力 (30%): 对 AI 领域的潜在影响
- 实用性 (20%): 实际应用价值
- 热门话题相关性 (20%): 与 LLM、Agent、多模态、RLHF 等热门话题的相关性

请返回排名后的论文 arXiv ID 数组，格式如：["2401.12345", "2401.67890", ...]
只返回前 ${ARXIV_CONSTANTS.PAPERS_TO_SAVE} 篇最重要的论文 ID。`,
          },
          {
            role: 'user',
            content: `请对以下 ${papers.length} 篇论文进行重要性排名：\n\n${papersText}\n\n请返回排名后的 arXiv ID 数组（JSON 格式）：`,
          },
        ],
        temperature: 0.2,
        max_tokens: 2000,
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      console.error(`[arXiv] Ranking API error: ${response.status}`);
      return fallbackRanking;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      return fallbackRanking;
    }

    const paperIds = papers.map((p) => p.arxivId);
    const rankedIds = parseRankingResponse(content, paperIds);

    if (!rankedIds || rankedIds.length < 5) {
      console.log('[arXiv] Failed to parse ranking, using fallback');
      return fallbackRanking;
    }

    // Validate IDs exist in input
    const validRankedIds = rankedIds.filter((id) => paperIds.includes(id));

    if (validRankedIds.length < 5) {
      return fallbackRanking;
    }

    console.log(`[arXiv] Ranked ${validRankedIds.length} papers`);
    return validRankedIds.slice(0, ARXIV_CONSTANTS.PAPERS_TO_SAVE);
  } catch (error) {
    console.error(`[arXiv] Ranking error: ${error instanceof Error ? error.message : 'Unknown'}`);
    return fallbackRanking;
  }
}

// ============================================
// Activity 4: startArxivFetchJob
// ============================================

/**
 * Start a new fetch job with race condition protection
 */
export async function startArxivFetchJob(triggeredBy?: string): Promise<StartArxivFetchJobResult> {
  return await db.$transaction(async (tx) => {
    // Check for existing IN_PROGRESS job
    const existingJob = await tx.arxivFetchJob.findFirst({
      where: { status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
    });

    if (existingJob) {
      // Check if job is stale (over 15 minutes)
      const isStale = Date.now() - existingJob.startedAt.getTime() > ARXIV_CONSTANTS.JOB_TIMEOUT;

      if (!isStale) {
        return { jobId: existingJob.id, alreadyRunning: true };
      }

      // Mark stale job as failed
      await tx.arxivFetchJob.update({
        where: { id: existingJob.id },
        data: {
          status: 'FAILED',
          completedAt: new Date(),
          errorMessage: 'Job timed out after 15 minutes',
        },
      });
    }

    // Check daily LLM quota
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const todayJobCount = await tx.arxivFetchJob.count({
      where: {
        status: 'COMPLETED',
        startedAt: { gte: today },
      },
    });

    if (todayJobCount >= ARXIV_CONSTANTS.DAILY_LLM_CALL_LIMIT) {
      throw new ArxivQuotaExceededError();
    }

    // Create new job
    const newJob = await tx.arxivFetchJob.create({
      data: {
        status: 'IN_PROGRESS',
        triggeredBy,
      },
    });

    return { jobId: newJob.id, alreadyRunning: false };
  });
}

// ============================================
// Activity 5: saveArxivPapers
// ============================================

/**
 * Save processed papers to database
 * Optimized: Batch query existing papers first to avoid N+1
 */
export async function saveArxivPapers(
  jobId: string,
  papers: ProcessedArxivPaper[]
): Promise<SavePapersResult> {
  if (papers.length === 0) {
    return { savedCount: 0, updatedCount: 0 };
  }

  // Step 1: Batch fetch all existing papers by arxivId
  const paperIds = papers.map((p) => p.arxivId);
  const existingPapers = await db.arxivPaper.findMany({
    where: { arxivId: { in: paperIds } },
    select: { id: true, arxivId: true, titleCn: true, abstractCn: true, conclusions: true },
  });

  // Step 2: Create lookup map for existing papers
  const existingMap = new Map(existingPapers.map((p) => [p.arxivId, p]));

  // Step 3: Separate papers into create and update lists
  const toCreate: ProcessedArxivPaper[] = [];
  const toUpdate: { paper: ProcessedArxivPaper; existing: (typeof existingPapers)[0] }[] = [];

  for (const paper of papers) {
    const existing = existingMap.get(paper.arxivId);
    if (existing) {
      toUpdate.push({ paper, existing });
    } else {
      toCreate.push(paper);
    }
  }

  // Step 4: Batch create new papers
  if (toCreate.length > 0) {
    await db.arxivPaper.createMany({
      data: toCreate.map((paper) => ({
        fetchJobId: jobId,
        arxivId: paper.arxivId,
        title: paper.title,
        titleCn: paper.titleCn,
        authors: paper.authors,
        abstract: paper.abstract,
        abstractCn: paper.abstractCn,
        conclusions: paper.conclusions,
        categories: paper.categories,
        pdfUrl: paper.pdfUrl,
        arxivUrl: paper.arxivUrl,
        publishedAt: paper.publishedAt,
        hotRank: paper.hotRank,
      })),
      skipDuplicates: true,
    });
  }

  // Step 5: Batch update existing papers in a transaction
  if (toUpdate.length > 0) {
    await db.$transaction(
      toUpdate.map(({ paper, existing }) =>
        db.arxivPaper.update({
          where: { id: existing.id },
          data: {
            titleCn: paper.titleCn || existing.titleCn,
            abstractCn: paper.abstractCn || existing.abstractCn,
            conclusions: paper.conclusions || existing.conclusions,
            hotRank: paper.hotRank,
            fetchJobId: jobId,
          },
        })
      )
    );
  }

  console.log(`[arXiv] Saved ${toCreate.length} new, updated ${toUpdate.length} existing papers`);
  return { savedCount: toCreate.length, updatedCount: toUpdate.length };
}

// ============================================
// Activity 6: updateArxivJobStatus
// ============================================

/**
 * Update fetch job status
 */
export async function updateArxivJobStatus(
  jobId: string,
  status: 'COMPLETED' | 'FAILED',
  itemCount: number,
  errorMessage?: string
): Promise<ArxivJobStatusInfo> {
  const job = await db.arxivFetchJob.update({
    where: { id: jobId },
    data: {
      status,
      completedAt: new Date(),
      itemCount,
      errorMessage,
    },
  });

  return {
    id: job.id,
    status: job.status,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    itemCount: job.itemCount,
    errorMessage: job.errorMessage,
  };
}

// ============================================
// Activity 7: getLatestArxivJobStatus
// ============================================

/**
 * Get the latest fetch job status
 */
export async function getLatestArxivJobStatus(): Promise<ArxivJobStatusInfo | null> {
  const job = await db.arxivFetchJob.findFirst({
    orderBy: { startedAt: 'desc' },
  });

  if (!job) {
    return null;
  }

  return {
    id: job.id,
    status: job.status,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    itemCount: job.itemCount,
    errorMessage: job.errorMessage,
  };
}

// ============================================
// Activity 8: publishArxivProgress
// ============================================

/**
 * Publish progress event to database
 */
export async function publishArxivProgress(input: ArxivPublishProgressInput): Promise<void> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const detail = input.detail ? JSON.parse(JSON.stringify(input.detail)) : undefined;
    await db.arxivProgressEvent.create({
      data: {
        jobId: input.jobId,
        userId: input.userId,
        type: input.type,
        stepName: input.step.name,
        stepCurrent: input.step.current,
        stepTotal: input.step.total,
        stepStatus: input.step.status,
        message: input.message,
        detail,
      },
    });
  } catch (error) {
    // Non-fatal: log and continue
    console.error(
      `[arXiv] Failed to publish progress: ${error instanceof Error ? error.message : 'Unknown'}`
    );
  }
}
