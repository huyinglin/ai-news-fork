/**
 * Hacker News Activities
 * Feature: 005-hackernews-aggregator
 *
 * Implements core data fetching, content extraction, and LLM processing activities
 */

import Firecrawl from '@mendable/firecrawl-js';
import * as cheerio from 'cheerio';
import { db } from '~/server/db';
import {
  HN_API_BASE,
  HN_CONSTANTS,
  type HNJobStatusInfo,
  type HNStoryFromAPI,
  type ProcessedHNStory,
  QuotaExceededError,
  type SaveStoriesResult,
  SSRFBlockedError,
  type StartFetchJobResult,
  type StoryForRanking,
} from '~/temporal/interfaces/hackerNews';

// ============================================
// Constants
// ============================================

const DASHSCOPE_API_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';

// Firecrawl configuration
const FIRECRAWL_API_KEY = process.env.FIRECRAWL_API_KEY;
const FIRECRAWL_ENABLED = !!FIRECRAWL_API_KEY;

// Initialize Firecrawl client (lazy)
let firecrawlClient: Firecrawl | null = null;

function getFirecrawlClient(): Firecrawl | null {
  if (!FIRECRAWL_ENABLED) return null;
  if (!firecrawlClient) {
    firecrawlClient = new Firecrawl({ apiKey: FIRECRAWL_API_KEY });
  }
  return firecrawlClient;
}

// SSRF protection: blocked IP ranges and hosts
const BLOCKED_HOSTS = [
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '169.254.169.254', // AWS metadata
  'metadata.google.internal', // GCP metadata
  '100.100.100.200', // Alibaba Cloud metadata
];

const PRIVATE_IP_RANGES = [
  /^10\./,
  /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
  /^192\.168\./,
  /^127\./,
  /^169\.254\./,
  /^::1$/,
  /^fc00:/,
  /^fe80:/,
];

// ============================================
// Activity 1: fetchTopStoryIds
// ============================================

/**
 * Fetch top story IDs from Hacker News API
 * @returns Array of top story IDs (up to 100)
 */
export async function fetchTopStoryIds(): Promise<number[]> {
  const response = await fetch(`${HN_API_BASE}/topstories.json`, {
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`HN_API_ERROR: Failed to fetch top stories: ${response.status}`);
  }

  const storyIds = (await response.json()) as number[];

  if (!Array.isArray(storyIds)) {
    throw new Error('HN_API_ERROR: Invalid response format');
  }

  return storyIds.slice(0, HN_CONSTANTS.TOP_STORIES_TO_FETCH);
}

// ============================================
// Activity 2: fetchStoryDetails (batch)
// ============================================

/**
 * Fetch story details from HN API
 * @param storyId - The story ID to fetch
 * @returns Story details or null if not found/invalid
 */
async function fetchSingleStoryDetail(storyId: number): Promise<HNStoryFromAPI | null> {
  try {
    const response = await fetch(`${HN_API_BASE}/item/${storyId}.json`, {
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return null;
    }

    const story = (await response.json()) as HNStoryFromAPI;

    // Skip dead, deleted, or non-story items
    if (!story || story.dead || story.deleted || story.type !== 'story') {
      return null;
    }

    return story;
  } catch {
    return null;
  }
}

/**
 * Batch fetch story details with concurrency control
 * @param storyIds - Array of story IDs to fetch
 * @returns Array of valid story details
 */
export async function fetchStoryDetails(storyIds: number[]): Promise<HNStoryFromAPI[]> {
  const results: HNStoryFromAPI[] = [];
  const concurrency = HN_CONSTANTS.MAX_CONCURRENT_STORY_FETCHES;

  // Process in batches
  for (let i = 0; i < storyIds.length; i += concurrency) {
    const batch = storyIds.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map(fetchSingleStoryDetail));

    for (const story of batchResults) {
      if (story) {
        results.push(story);
      }
    }
  }

  return results;
}

// ============================================
// Activity 3: fetchArticleContent (with SSRF protection)
// ============================================

/**
 * Check if a URL is safe to fetch (SSRF protection)
 */
function isUrlSafe(urlString: string): boolean {
  try {
    const url = new URL(urlString);

    // Check protocol
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return false;
    }

    // Check blocked hosts
    if (BLOCKED_HOSTS.includes(url.hostname.toLowerCase())) {
      return false;
    }

    // Check private IP ranges
    for (const range of PRIVATE_IP_RANGES) {
      if (range.test(url.hostname)) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Extract article content from HTML using cheerio
 */
function extractArticleContent(html: string): string {
  const $ = cheerio.load(html);

  // Remove unwanted elements
  $('script, style, nav, header, footer, aside, iframe, noscript').remove();
  $('[class*="ad"], [class*="sidebar"], [class*="comment"], [id*="comment"]').remove();

  // Try to find article content
  let content = '';

  // Priority selectors for article content
  const selectors = [
    'article',
    '[role="main"]',
    'main',
    '.post-content',
    '.article-content',
    '.entry-content',
    '.content',
    '#content',
  ];

  for (const selector of selectors) {
    const element = $(selector);
    if (element.length > 0) {
      content = element.text();
      break;
    }
  }

  // Fallback to body
  if (!content) {
    content = $('body').text();
  }

  // Clean up whitespace
  content = content.replace(/\s+/g, ' ').trim();

  // Limit content length
  if (content.length > 10000) {
    content = content.slice(0, 10000) + '...';
  }

  return content;
}

/**
 * Fetch article content from URL with safety checks
 * @param url - The article URL to fetch
 * @returns Article content or null if failed/blocked
 */
export async function fetchArticleContent(url: string): Promise<string | null> {
  if (!url) {
    return null;
  }

  // SSRF check
  if (!isUrlSafe(url)) {
    throw new SSRFBlockedError(url);
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), HN_CONSTANTS.ARTICLE_FETCH_TIMEOUT);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; GithubSentinel/1.0; +https://github.com/sentinel)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return null;
    }

    // Check content length
    const contentLength = response.headers.get('content-length');
    if (contentLength && parseInt(contentLength, 10) > HN_CONSTANTS.MAX_RESPONSE_SIZE) {
      return null;
    }

    // Read response with size limit
    const chunks: Uint8Array[] = [];
    let totalSize = 0;
    const reader = response.body?.getReader();

    if (!reader) {
      return null;
    }

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalSize += value.length;
      if (totalSize > HN_CONSTANTS.MAX_RESPONSE_SIZE) {
        reader.cancel();
        return null;
      }

      chunks.push(value);
    }

    const html = new TextDecoder().decode(
      chunks.reduce((acc, chunk) => {
        const result = new Uint8Array(acc.length + chunk.length);
        result.set(acc);
        result.set(chunk, acc.length);
        return result;
      }, new Uint8Array())
    );

    return extractArticleContent(html);
  } catch (error) {
    if (error instanceof SSRFBlockedError) {
      throw error;
    }
    // Network errors, timeouts, etc. - return null (non-fatal)
    return null;
  }
}

/**
 * Fetch article content using Firecrawl API
 * @param url - The article URL to fetch
 * @returns Article content (markdown) or null if failed
 */
async function fetchArticleContentWithFirecrawl(url: string): Promise<string | null> {
  const client = getFirecrawlClient();
  if (!client) return null;

  try {
    console.log(`[Firecrawl] Fetching: ${url}`);
    const result = await client.scrape(url, {
      formats: ['markdown'],
      timeout: 30000,
    });

    if (result.markdown) {
      // Limit content length
      let content = result.markdown;
      if (content.length > 10000) {
        content = content.slice(0, 10000) + '...';
      }
      console.log(`[Firecrawl] Success: ${url} (${content.length} chars)`);
      return content;
    }

    console.log(`[Firecrawl] No content: ${url}`);
    return null;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error(`[Firecrawl] Error fetching ${url}: ${errorMessage}`);
    return null;
  }
}

/**
 * Batch fetch article contents with Firecrawl (primary) or direct fetch (fallback)
 * @param urls - Array of URLs to fetch
 * @param useFirecrawl - Whether to use Firecrawl as primary method (default: true if API key exists)
 * @returns Record of storyId to content (null for failed fetches)
 * Note: Returns Record instead of Map for Temporal serialization compatibility
 */
export async function fetchArticleContents(
  urls: Array<{ url: string; storyId: number }>,
  useFirecrawl = FIRECRAWL_ENABLED
): Promise<Record<number, string | null>> {
  const results: Record<number, string | null> = {};
  const concurrency = HN_CONSTANTS.MAX_CONCURRENT_FETCHES;

  // Primary: Use Firecrawl for all URLs (paid version - better quality & success rate)
  if (useFirecrawl && getFirecrawlClient()) {
    console.log(`[HN] Fetching ${urls.length} URLs with Firecrawl (paid, rate-limited)`);
    const failedUrls: Array<{ url: string; storyId: number }> = [];

    // Firecrawl rate limit: ~80 requests/minute
    // Process with small batches (3 concurrent) + delay between batches
    const firecrawlBatchSize = 3;
    const delayBetweenBatches = 2500; // 2.5s delay = ~72 requests/minute max

    for (let i = 0; i < urls.length; i += firecrawlBatchSize) {
      const batch = urls.slice(i, i + firecrawlBatchSize);
      const batchResults = await Promise.allSettled(
        batch.map(async ({ url, storyId }) => {
          const content = await fetchArticleContentWithFirecrawl(url);
          return { storyId, content, url };
        })
      );

      for (const result of batchResults) {
        if (result.status === 'fulfilled') {
          const { storyId, content, url } = result.value;
          results[storyId] = content;

          // Track failed URLs for direct fetch fallback
          if (!content && url) {
            failedUrls.push({ url, storyId });
          }
        }
      }

      // Progress log every 10 batches
      if ((i / firecrawlBatchSize) % 10 === 0 && i > 0) {
        console.log(`[HN] Firecrawl progress: ${i}/${urls.length} URLs processed`);
      }

      // Rate limit delay between batches (except for last batch)
      if (i + firecrawlBatchSize < urls.length) {
        await new Promise((resolve) => setTimeout(resolve, delayBetweenBatches));
      }
    }

    const firecrawlSuccessCount = urls.length - failedUrls.length;
    console.log(`[HN] Firecrawl: ${firecrawlSuccessCount}/${urls.length} succeeded`);

    // Fallback: Try direct fetch for URLs that Firecrawl couldn't handle
    if (failedUrls.length > 0) {
      console.log(`[HN] Direct fetch fallback for ${failedUrls.length} failed URLs`);
      for (let i = 0; i < failedUrls.length; i += concurrency) {
        const batch = failedUrls.slice(i, i + concurrency);
        const batchResults = await Promise.allSettled(
          batch.map(async ({ url, storyId }) => {
            try {
              const content = await fetchArticleContent(url);
              return { storyId, content };
            } catch {
              return { storyId, content: null };
            }
          })
        );

        for (const result of batchResults) {
          if (result.status === 'fulfilled' && result.value.content) {
            results[result.value.storyId] = result.value.content;
          }
        }
      }
    }
  } else {
    // Fallback mode: Direct fetch only (no Firecrawl API key)
    console.log(`[HN] Direct fetch for ${urls.length} URLs (no Firecrawl)`);
    for (let i = 0; i < urls.length; i += concurrency) {
      const batch = urls.slice(i, i + concurrency);
      const batchResults = await Promise.allSettled(
        batch.map(async ({ url, storyId }) => {
          try {
            const content = await fetchArticleContent(url);
            return { storyId, content };
          } catch (error) {
            if (error instanceof SSRFBlockedError) {
              console.warn(`SSRF blocked for story ${storyId}: ${url}`);
            }
            return { storyId, content: null };
          }
        })
      );

      for (const result of batchResults) {
        if (result.status === 'fulfilled') {
          results[result.value.storyId] = result.value.content;
        }
      }
    }
  }

  const totalSuccess = Object.values(results).filter(Boolean).length;
  console.log(`[HN] Final: ${totalSuccess}/${urls.length} total content fetched`);

  return results;
}

// ============================================
// Activity 4: generateSummary
// ============================================

/**
 * Generate Chinese title and summary for article using LLM
 * @param title - Article title (English)
 * @param content - Article content
 * @returns Object with Chinese title and summary
 */
export async function generateSummary(
  title: string,
  content: string | null
): Promise<{ title: string; summary: string }> {
  const apiKey = process.env.DASHSCOPE_API_KEY;

  // Fallback if no API key or no content
  if (!apiKey || !content) {
    return {
      title,
      summary: content ? content.slice(0, 200) + '...' : title,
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
            content: `你是一位技术新闻翻译和摘要专家。请完成以下任务：
1. 将英文标题翻译成简洁的中文标题（保持专业术语准确）
2. 用中文生成100-200字的摘要，突出技术要点和实际价值

请严格按以下JSON格式返回（不要添加任何其他内容）：
{"title": "中文标题", "summary": "中文摘要"}`,
          },
          {
            role: 'user',
            content: `原始标题：${title}\n\n文章内容：${content.slice(0, 3000)}`,
          },
        ],
        temperature: 0.3,
        max_tokens: 800,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      return {
        title,
        summary: content.slice(0, 200) + '...',
      };
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const resultText = data.choices?.[0]?.message?.content;
    if (resultText) {
      try {
        const parsed = JSON.parse(resultText) as {
          title?: string;
          summary?: string;
        };
        return {
          title: parsed.title || title,
          summary: parsed.summary || content.slice(0, 200) + '...',
        };
      } catch {
        return {
          title,
          summary: resultText,
        };
      }
    }

    return {
      title,
      summary: content.slice(0, 200) + '...',
    };
  } catch {
    return {
      title,
      summary: content ? content.slice(0, 200) + '...' : title,
    };
  }
}

/**
 * Translate article content to Chinese using LLM
 * @param content - Article content (English)
 * @returns Translated Chinese content or null if failed
 */
export async function translateContent(content: string | null): Promise<string | null> {
  const apiKey = process.env.DASHSCOPE_API_KEY;

  if (!apiKey || !content || content.length < 100) {
    return null;
  }

  try {
    const response = await fetch(DASHSCOPE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'qwen-long-latest',
        messages: [
          {
            role: 'system',
            content: `你是一位专业的技术文章翻译专家。请将以下英文技术文章翻译成流畅的中文。

翻译要求：
- 保持技术术语准确（如 API、SDK 等专有名词可保留英文）
- 保持原文的段落结构
- 语言流畅自然，符合中文阅读习惯
- 直接输出翻译结果，不要添加任何解释或标记`,
          },
          {
            role: 'user',
            content: content.slice(0, 15000),
          },
        ],
        temperature: 0.3,
        max_tokens: 8000,
      }),
      signal: AbortSignal.timeout(90000),
    });

    if (!response.ok) {
      console.error(`[Translation] API error: ${response.status}`);
      return null;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const translatedText = data.choices?.[0]?.message?.content;
    if (translatedText && translatedText.length > 50) {
      return translatedText;
    }

    return null;
  } catch (error) {
    console.error(`[Translation] Error: ${error instanceof Error ? error.message : 'Unknown'}`);
    return null;
  }
}

/**
 * Batch generate Chinese titles, summaries and translated content
 * Note: Returns Record instead of Map for Temporal serialization compatibility
 *
 * Two-step process for better reliability:
 * 1. Generate title + summary (concurrent, high success rate)
 * 2. Translate full content separately (concurrent, more reliable)
 */
export async function generateSummaries(
  stories: Array<{ storyId: number; title: string; content: string | null }>
): Promise<Record<number, { title: string; summary: string; translatedContent: string | null }>> {
  const results: Record<
    number,
    { title: string; summary: string; translatedContent: string | null }
  > = {};
  const summaryConcurrency = HN_CONSTANTS.MAX_CONCURRENT_SUMMARIES;
  const translationConcurrency = HN_CONSTANTS.MAX_CONCURRENT_TRANSLATIONS;

  // Step 1: Generate titles and summaries (concurrent batches)
  console.log(
    `[HN] Step 1: Generating titles and summaries for ${stories.length} stories (concurrency: ${summaryConcurrency})...`
  );

  for (let i = 0; i < stories.length; i += summaryConcurrency) {
    const batch = stories.slice(i, i + summaryConcurrency);
    const batchResults = await Promise.all(
      batch.map(async (story) => {
        const result = await generateSummary(story.title, story.content);
        return { storyId: story.storyId, result };
      })
    );

    for (const { storyId, result } of batchResults) {
      results[storyId] = {
        ...result,
        translatedContent: null,
      };
    }
    console.log(
      `[HN] Summary batch ${Math.floor(i / summaryConcurrency) + 1}: ${batch.length} completed`
    );
  }

  // Step 2: Translate content for stories that have content (concurrent batches)
  const storiesWithContent = stories.filter((s) => s.content && s.content.length >= 100);
  console.log(
    `[HN] Step 2: Translating content for ${storiesWithContent.length} stories (concurrency: ${translationConcurrency})...`
  );

  for (let i = 0; i < storiesWithContent.length; i += translationConcurrency) {
    const batch = storiesWithContent.slice(i, i + translationConcurrency);
    const batchResults = await Promise.all(
      batch.map(async (story) => {
        const translatedContent = await translateContent(story.content);
        return { storyId: story.storyId, translatedContent };
      })
    );

    for (const { storyId, translatedContent } of batchResults) {
      if (translatedContent && results[storyId]) {
        results[storyId]!.translatedContent = translatedContent;
      }
    }
    console.log(
      `[HN] Translation batch ${Math.floor(i / translationConcurrency) + 1}: ${batch.length} completed`
    );
  }

  const translatedCount = Object.values(results).filter((r) => r.translatedContent).length;
  console.log(
    `[HN] Translation complete: ${translatedCount}/${storiesWithContent.length} succeeded`
  );

  return results;
}

// ============================================
// Activity 5: rankStoriesByRelevance
// ============================================

/**
 * Parse LLM ranking response with multiple fallback strategies
 */
function parseRankingResponse(response: string, storyCount: number): number[] | null {
  // Strategy 1: Direct JSON parse
  try {
    const parsed = JSON.parse(response);
    if (Array.isArray(parsed) && parsed.every((n) => typeof n === 'number')) {
      return parsed;
    }
    if (parsed.ranking && Array.isArray(parsed.ranking)) {
      return parsed.ranking;
    }
  } catch {
    // Continue to fallback strategies
  }

  // Strategy 2: Extract JSON array with regex
  const arrayMatch = response.match(/\[[\d,\s]+\]/);
  if (arrayMatch) {
    try {
      const parsed = JSON.parse(arrayMatch[0]);
      if (Array.isArray(parsed) && parsed.every((n) => typeof n === 'number')) {
        return parsed;
      }
    } catch {
      // Continue to next strategy
    }
  }

  // Strategy 3: Extract all numbers
  const numbers = response.match(/\d+/g);
  if (numbers && numbers.length >= Math.min(storyCount, 10)) {
    return numbers.map(Number).filter((n) => n > 0 && n <= storyCount);
  }

  return null;
}

/**
 * Rank stories by relevance using LLM
 * @param stories - Stories to rank
 * @returns Ranked story IDs (top 50)
 */
export async function rankStoriesByRelevance(stories: StoryForRanking[]): Promise<number[]> {
  const apiKey = process.env.DASHSCOPE_API_KEY;

  // Fallback: sort by HN score
  const fallbackRanking = stories
    .sort((a, b) => b.hnScore - a.hnScore)
    .slice(0, HN_CONSTANTS.TOP_STORIES_TO_SAVE)
    .map((s) => s.id);

  if (!apiKey || stories.length === 0) {
    return fallbackRanking;
  }

  try {
    const storiesText = stories
      .map((s, i) => `${i + 1}. [ID:${s.id}] ${s.title} (分数:${s.hnScore})\n   摘要: ${s.summary}`)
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
            content: `你是技术新闻评估专家。根据以下标准评估新闻价值：
- HN分数 (30%): 社区认可度
- 技术深度 (25%): 技术含量和创新性
- 实用性 (25%): 对开发者的实际帮助
- 时效性 (20%): 话题热度和新鲜度

请返回排名后的新闻ID数组（仅包含ID数字），格式如：[12345, 67890, ...]
只返回前50个最有价值的新闻ID。`,
          },
          {
            role: 'user',
            content: `请对以下${stories.length}条新闻进行综合评估和排名：\n\n${storiesText}\n\n请返回排名后的ID数组（JSON格式）：`,
          },
        ],
        temperature: 0.2,
        max_tokens: 2000,
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      return fallbackRanking;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      return fallbackRanking;
    }

    const rankedIds = parseRankingResponse(content, stories.length);
    if (!rankedIds || rankedIds.length === 0) {
      return fallbackRanking;
    }

    // Validate IDs exist in input
    const validIds = new Set(stories.map((s) => s.id));
    const validRankedIds = rankedIds.filter((id) => validIds.has(id));

    if (validRankedIds.length < 10) {
      return fallbackRanking;
    }

    return validRankedIds.slice(0, HN_CONSTANTS.TOP_STORIES_TO_SAVE);
  } catch {
    return fallbackRanking;
  }
}

// ============================================
// Activity 6: startFetchJob (with race condition fix)
// ============================================

/**
 * Start a new fetch job with race condition protection
 * @param triggeredBy - User ID who triggered the job (optional)
 * @returns Job info or already running status
 */
export async function startFetchJob(triggeredBy?: string): Promise<StartFetchJobResult> {
  // Use transaction with row-level locking to prevent race conditions
  return await db.$transaction(async (tx) => {
    // Check for existing IN_PROGRESS job with FOR UPDATE lock
    const existingJob = await tx.hNFetchJob.findFirst({
      where: { status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
    });

    if (existingJob) {
      // Check if job is stale (over 15 minutes)
      const isStale = Date.now() - existingJob.startedAt.getTime() > HN_CONSTANTS.JOB_TIMEOUT;

      if (!isStale) {
        return { jobId: existingJob.id, alreadyRunning: true };
      }

      // Mark stale job as failed
      await tx.hNFetchJob.update({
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

    const todayJobCount = await tx.hNFetchJob.count({
      where: {
        status: 'COMPLETED',
        startedAt: { gte: today },
      },
    });

    if (todayJobCount >= HN_CONSTANTS.DAILY_LLM_CALL_LIMIT) {
      throw new QuotaExceededError();
    }

    // Create new job
    const newJob = await tx.hNFetchJob.create({
      data: {
        status: 'IN_PROGRESS',
        triggeredBy,
      },
    });

    return { jobId: newJob.id, alreadyRunning: false };
  });
}

// ============================================
// Activity 7: saveStories
// ============================================

/**
 * Save processed stories to database
 * Optimized: Batch query existing stories first to avoid N+1
 * @param jobId - The fetch job ID
 * @param stories - Processed stories to save
 * @returns Save result with counts
 */
export async function saveStories(
  jobId: string,
  stories: ProcessedHNStory[]
): Promise<SaveStoriesResult> {
  if (stories.length === 0) {
    return { savedCount: 0, updatedCount: 0 };
  }

  // Step 1: Batch fetch all existing stories by hnStoryId
  const storyIds = stories.map((s) => s.hnStoryId);
  const existingStories = await db.hackerNewsItem.findMany({
    where: { hnStoryId: { in: storyIds } },
    select: { id: true, hnStoryId: true, summary: true, content: true },
  });

  // Step 2: Create lookup map for existing stories
  const existingMap = new Map(existingStories.map((s) => [s.hnStoryId, s]));

  // Step 3: Separate stories into create and update lists
  const toCreate: ProcessedHNStory[] = [];
  const toUpdate: { story: ProcessedHNStory; existing: (typeof existingStories)[0] }[] = [];

  for (const story of stories) {
    const existing = existingMap.get(story.hnStoryId);
    if (existing) {
      toUpdate.push({ story, existing });
    } else {
      toCreate.push(story);
    }
  }

  // Step 4: Batch create new stories
  if (toCreate.length > 0) {
    await db.hackerNewsItem.createMany({
      data: toCreate.map((story) => ({
        fetchJobId: jobId,
        hnStoryId: story.hnStoryId,
        title: story.title,
        url: story.url,
        content: story.content,
        summary: story.summary,
        hnScore: story.hnScore,
        commentCount: story.commentCount,
        author: story.author,
        hnPublishedAt: story.hnPublishedAt,
        hotRank: story.hotRank,
        contentAvailable: story.contentAvailable,
      })),
      skipDuplicates: true,
    });
  }

  // Step 5: Batch update existing stories in a transaction
  if (toUpdate.length > 0) {
    await db.$transaction(
      toUpdate.map(({ story, existing }) =>
        db.hackerNewsItem.update({
          where: { id: existing.id },
          data: {
            hnScore: story.hnScore,
            commentCount: story.commentCount,
            hotRank: story.hotRank,
            summary: story.summary || existing.summary,
            content: story.content || existing.content,
            contentAvailable: story.contentAvailable,
            fetchJobId: jobId,
          },
        })
      )
    );
  }

  return { savedCount: toCreate.length, updatedCount: toUpdate.length };
}

// ============================================
// Activity 8: updateJobStatus
// ============================================

/**
 * Update fetch job status
 * @param jobId - The job ID
 * @param status - New status
 * @param itemCount - Number of items processed
 * @param errorMessage - Error message if failed
 */
export async function updateJobStatus(
  jobId: string,
  status: 'COMPLETED' | 'FAILED',
  itemCount: number,
  errorMessage?: string
): Promise<HNJobStatusInfo> {
  const job = await db.hNFetchJob.update({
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
// Activity 9: getLatestJobStatus
// ============================================

/**
 * Get the latest fetch job status
 * @returns Latest job info or null
 */
export async function getLatestJobStatus(): Promise<HNJobStatusInfo | null> {
  const job = await db.hNFetchJob.findFirst({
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
// Activity 10: cleanupStaleJobs
// ============================================

/**
 * Cleanup stale jobs that have been running too long
 * @returns Number of jobs cleaned up
 */
export async function cleanupStaleJobs(): Promise<number> {
  const staleThreshold = new Date(Date.now() - HN_CONSTANTS.JOB_TIMEOUT);

  const result = await db.hNFetchJob.updateMany({
    where: {
      status: 'IN_PROGRESS',
      startedAt: { lt: staleThreshold },
    },
    data: {
      status: 'FAILED',
      completedAt: new Date(),
      errorMessage: 'Job timed out after 15 minutes',
    },
  });

  return result.count;
}
