/**
 * GitHub Trending Activities
 * Feature: 007-github-trending
 *
 * Implements core data fetching, content extraction, and LLM processing activities
 * for GitHub Trending repositories and developers.
 */

import Firecrawl from '@mendable/firecrawl-js';
import { createId } from '@paralleldrive/cuid2';
import * as cheerio from 'cheerio';
import { getRedisPublisher } from '~/lib/progress-pubsub';
import { db } from '~/server/db';
import {
  type EnrichedTrendingDeveloper,
  type EnrichedTrendingRepo,
  type LanguageStat,
  type PublishTrendingProgressInput,
  type StartTrendingFetchJobResult,
  TRENDING_CONSTANTS,
  type TrendingContributor,
  type TrendingDateRange,
  type TrendingDeveloperData,
  type TrendingJobStatusInfo,
  TrendingParseError,
  type TrendingProgressEvent,
  type TrendingProgressStepStatus,
  TrendingRateLimitError,
  type TrendingRepoData,
} from '~/temporal/interfaces/trending';
import type { Prisma } from '../../../../generated/prisma';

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

// Date range URL parameter mapping
const DATE_RANGE_PARAM: Record<TrendingDateRange, string> = {
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
};

// GitHub language colors (subset of most common languages)
const LANGUAGE_COLORS: Record<string, string> = {
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  Python: '#3572A5',
  Java: '#b07219',
  'C++': '#f34b7d',
  C: '#555555',
  'C#': '#178600',
  Go: '#00ADD8',
  Rust: '#dea584',
  Ruby: '#701516',
  PHP: '#4F5D95',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  Scala: '#c22d40',
  Shell: '#89e051',
  PowerShell: '#012456',
  Dockerfile: '#384d54',
  HTML: '#e34c26',
  CSS: '#563d7c',
  SCSS: '#c6538c',
  Vue: '#41b883',
  Svelte: '#ff3e00',
  Dart: '#00B4AB',
  Lua: '#000080',
  Perl: '#0298c3',
  R: '#198CE7',
  Julia: '#a270ba',
  Haskell: '#5e5086',
  Elixir: '#6e4a7e',
  Erlang: '#B83998',
  Clojure: '#db5855',
  'Objective-C': '#438eff',
  Assembly: '#6E4C13',
  Makefile: '#427819',
  CMake: '#DA3434',
  YAML: '#cb171e',
  JSON: '#292929',
  Markdown: '#083fa1',
  TeX: '#3D6117',
  Jupyter: '#DA5B0B',
  Nix: '#7e7eff',
  Zig: '#ec915c',
  Nim: '#ffc200',
  V: '#4f87c4',
  OCaml: '#3be133',
  'F#': '#b845fc',
  Groovy: '#4298b8',
  Vala: '#a56de2',
  VHDL: '#adb2cb',
  Verilog: '#b2b7f8',
  Solidity: '#AA6746',
  Move: '#4a137a',
  Cairo: '#ff4a48',
};

// ============================================
// T008: HTTP Request Utilities
// ============================================

/**
 * Build GitHub Trending URL with optional filters
 */
export function buildTrendingUrl(
  type: 'repos' | 'developers',
  dateRange: TrendingDateRange,
  programmingLanguage?: string,
  spokenLanguage?: string
): string {
  const base = TRENDING_CONSTANTS.GITHUB_TRENDING_BASE_URL;
  const since = DATE_RANGE_PARAM[dateRange];

  // Build query params
  const params = new URLSearchParams();
  params.set('since', since);
  if (spokenLanguage) {
    params.set('spoken_language_code', spokenLanguage);
  }

  const queryString = params.toString();

  if (type === 'repos') {
    const langPath = programmingLanguage ? `/${encodeURIComponent(programmingLanguage)}` : '';
    return `${base}${langPath}?${queryString}`;
  } else {
    const langPath = programmingLanguage ? `/${encodeURIComponent(programmingLanguage)}` : '';
    return `${base}/developers${langPath}?${queryString}`;
  }
}

/**
 * Fetch with exponential backoff retry
 */
export async function fetchWithRetry(
  url: string,
  options: RequestInit = {},
  maxRetries = TRENDING_CONSTANTS.MAX_RETRIES,
  baseDelay = TRENDING_CONSTANTS.BASE_RETRY_DELAY
): Promise<Response> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          'User-Agent': TRENDING_CONSTANTS.GITHUB_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          ...options.headers,
        },
        signal: AbortSignal.timeout(TRENDING_CONSTANTS.REQUEST_TIMEOUT),
      });

      // Check for rate limiting
      if (response.status === 429) {
        const retryAfter = parseInt(response.headers.get('retry-after') ?? '60', 10);
        throw new TrendingRateLimitError(retryAfter);
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return response;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      // Don't retry rate limit errors
      if (error instanceof TrendingRateLimitError) {
        throw error;
      }

      // Exponential backoff
      if (attempt < maxRetries - 1) {
        const delay = baseDelay * 2 ** attempt;
        console.log(
          `[Trending] Retry ${attempt + 1}/${maxRetries} after ${delay}ms: ${lastError.message}`
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError ?? new Error('Unknown fetch error');
}

// ============================================
// T009: Cheerio Parsing Functions
// ============================================

/**
 * Parse trending repositories from HTML using Cheerio
 */
export function parseReposWithCheerio(html: string): TrendingRepoData[] {
  const $ = cheerio.load(html);
  const repos: TrendingRepoData[] = [];

  $('article.Box-row').each((index, element) => {
    try {
      const $row = $(element);

      // Repository name (owner/repo)
      const repoLink = $row.find('h2 a').attr('href');
      if (!repoLink) return;

      const repoFullName = repoLink.replace(/^\//, '').trim();
      const repoUrl = `https://github.com${repoLink}`;

      // Description
      const description = $row.find('p.col-9').text().trim() || null;

      // Language
      const languageElement = $row.find('[itemprop="programmingLanguage"]');
      const language = languageElement.text().trim() || null;

      // Language color
      const languageColorStyle = $row.find('.repo-language-color').attr('style');
      const languageColorMatch = languageColorStyle?.match(/background-color:\s*(#[a-fA-F0-9]+)/);
      const languageColor = languageColorMatch?.[1] ?? null;

      // Stars and forks
      const statsLinks = $row.find('a.Link--muted');
      let stars = 0;
      let forks = 0;

      statsLinks.each((_, link) => {
        const href = $(link).attr('href') ?? '';
        const text = $(link).text().trim().replace(/,/g, '');
        const num = parseInt(text, 10) || 0;

        if (href.includes('/stargazers')) {
          stars = num;
        } else if (href.includes('/forks')) {
          forks = num;
        }
      });

      // Stars today
      const starsTodayText = $row.find('.float-sm-right').text().trim();
      const starsTodayMatch = starsTodayText.match(/([\d,]+)\s+stars?\s+/i);
      const starsToday = starsTodayMatch?.[1]
        ? parseInt(starsTodayMatch[1].replace(/,/g, ''), 10)
        : 0;

      // Built by (contributors)
      const builtBy: TrendingContributor[] = [];
      $row.find('span.d-inline-block img').each((_, img) => {
        const $img = $(img);
        const avatarUrl = $img.attr('src') ?? '';
        const alt = $img.attr('alt')?.replace(/^@/, '') ?? '';
        if (alt && avatarUrl) {
          builtBy.push({
            username: alt,
            avatarUrl: avatarUrl.replace(/\?.*$/, ''), // Remove query params
            profileUrl: `https://github.com/${alt}`,
          });
        }
      });

      repos.push({
        repoFullName,
        repoUrl,
        description,
        language,
        languageColor,
        stars,
        forks,
        starsToday,
        builtBy,
        rank: index + 1,
      });
    } catch (error) {
      console.error(`[Trending] Failed to parse repo at index ${index}:`, error);
    }
  });

  return repos;
}

/**
 * Parse trending developers from HTML using Cheerio
 */
export function parseDevelopersWithCheerio(html: string): TrendingDeveloperData[] {
  const $ = cheerio.load(html);
  const developers: TrendingDeveloperData[] = [];

  $('article.Box-row').each((index, element) => {
    try {
      const $row = $(element);

      // Username and profile URL
      const profileLink = $row.find('h1.h3 a').attr('href');
      if (!profileLink) return;

      const username = profileLink.replace(/^\//, '').trim();
      const profileUrl = `https://github.com${profileLink}`;

      // Avatar (class can be 'avatar', 'avatar-user', or 'rounded avatar-user')
      const avatarUrl = $row.find('img[class*="avatar"]').attr('src')?.replace(/\?.*$/, '') ?? null;

      // Display name
      const name = $row.find('p.f4 a').text().trim() || null;

      // Sponsorable
      const sponsorable = $row.find('.octicon-heart').length > 0;

      // Popular repo
      const popularRepoLink = $row.find('article h1 a').attr('href');
      const popularRepo = popularRepoLink ? (popularRepoLink.split('/').pop() ?? null) : null;
      const popularRepoUrl = popularRepoLink ? `https://github.com${popularRepoLink}` : null;
      const popularRepoDesc = $row.find('article .f6').text().trim() || null;

      developers.push({
        username,
        profileUrl,
        avatarUrl,
        name,
        sponsorable,
        popularRepo,
        popularRepoUrl,
        popularRepoDesc,
        rank: index + 1,
      });
    } catch (error) {
      console.error(`[Trending] Failed to parse developer at index ${index}:`, error);
    }
  });

  return developers;
}

// ============================================
// T010: Hybrid Fetch Strategy
// ============================================

/**
 * Fetch trending repositories with Cheerio (primary) + Firecrawl fallback
 */
export async function fetchTrendingRepos(
  dateRange: TrendingDateRange,
  programmingLanguage?: string,
  spokenLanguage?: string
): Promise<TrendingRepoData[]> {
  const url = buildTrendingUrl('repos', dateRange, programmingLanguage, spokenLanguage);
  console.log(`[Trending] Fetching repos from: ${url}`);

  try {
    // Primary: Cheerio
    const response = await fetchWithRetry(url);
    const html = await response.text();
    const repos = parseReposWithCheerio(html);

    if (repos.length > 0) {
      console.log(`[Trending] Parsed ${repos.length} repos with Cheerio`);
      return repos.slice(0, TRENDING_CONSTANTS.REPOS_TO_FETCH);
    }

    // Fallback: Firecrawl
    if (FIRECRAWL_ENABLED) {
      console.log(`[Trending] Cheerio failed, trying Firecrawl for ${url}`);
      const client = getFirecrawlClient();
      if (client) {
        const result = await client.scrape(url, {
          formats: ['html'],
          timeout: 30000,
        });

        if (result.html) {
          const firecrawlRepos = parseReposWithCheerio(result.html);
          console.log(`[Trending] Parsed ${firecrawlRepos.length} repos with Firecrawl`);
          return firecrawlRepos.slice(0, TRENDING_CONSTANTS.REPOS_TO_FETCH);
        }
      }
    }

    return [];
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[Trending] Failed to fetch repos: ${errorMessage}`);
    throw error;
  }
}

/**
 * Fetch trending developers with Cheerio (primary) + Firecrawl fallback
 */
export async function fetchTrendingDevelopers(
  dateRange: TrendingDateRange,
  programmingLanguage?: string,
  spokenLanguage?: string
): Promise<TrendingDeveloperData[]> {
  const url = buildTrendingUrl('developers', dateRange, programmingLanguage, spokenLanguage);
  console.log(`[Trending] Fetching developers from: ${url}`);

  try {
    // Primary: Cheerio
    const response = await fetchWithRetry(url);
    const html = await response.text();
    const developers = parseDevelopersWithCheerio(html);

    if (developers.length > 0) {
      console.log(`[Trending] Parsed ${developers.length} developers with Cheerio`);
      return developers.slice(0, TRENDING_CONSTANTS.DEVELOPERS_TO_FETCH);
    }

    // Fallback: Firecrawl
    if (FIRECRAWL_ENABLED) {
      console.log(`[Trending] Cheerio failed, trying Firecrawl for developers`);
      const client = getFirecrawlClient();
      if (client) {
        const result = await client.scrape(url, {
          formats: ['html'],
          timeout: 30000,
        });

        if (result.html) {
          const firecrawlDevs = parseDevelopersWithCheerio(result.html);
          console.log(`[Trending] Parsed ${firecrawlDevs.length} developers with Firecrawl`);
          return firecrawlDevs.slice(0, TRENDING_CONSTANTS.DEVELOPERS_TO_FETCH);
        }
      }
    }

    return [];
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[Trending] Failed to fetch developers: ${errorMessage}`);
    throw new TrendingParseError(errorMessage);
  }
}

// ============================================
// T011: LLM Generation Functions
// ============================================

/**
 * Generate Chinese introduction for a single repository
 */
export async function generateRepoIntro(repo: TrendingRepoData): Promise<string | null> {
  const apiKey = process.env.DASHSCOPE_API_KEY;

  if (!apiKey) {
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
        model: 'qwen-turbo',
        messages: [
          {
            role: 'system',
            content: `你是一位开源项目专家，请为 GitHub 仓库生成简洁的中文介绍。

要求：
- 用 1-2 句话介绍项目的主要功能和特点
- 适合中文开发者阅读
- 直接输出介绍文字，不要添加任何格式或标记`,
          },
          {
            role: 'user',
            content: `仓库名: ${repo.repoFullName}
描述: ${repo.description ?? '无描述'}
语言: ${repo.language ?? '未知'}
Stars: ${repo.stars}
今日新增: ${repo.starsToday}`,
          },
        ],
        temperature: 0.3,
        max_tokens: 200,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      console.error(`[Trending LLM] API error: ${response.status}`);
      return null;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    return data.choices?.[0]?.message?.content?.trim() ?? null;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[Trending LLM] Error generating repo intro: ${errorMessage}`);
    return null;
  }
}

/**
 * Generate Chinese introduction for a single developer
 */
export async function generateDeveloperIntro(dev: TrendingDeveloperData): Promise<string | null> {
  const apiKey = process.env.DASHSCOPE_API_KEY;

  if (!apiKey) {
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
        model: 'qwen-turbo',
        messages: [
          {
            role: 'system',
            content: `你是一位技术社区专家，请为 GitHub 开发者生成简洁的中文介绍。

要求：
- 用 1-2 句话介绍这位开发者
- 适合中文开发者了解
- 直接输出介绍文字，不要添加任何格式或标记`,
          },
          {
            role: 'user',
            content: `用户名: ${dev.username}
名称: ${dev.name ?? '未知'}
热门仓库: ${dev.popularRepo ?? '无'}
仓库描述: ${dev.popularRepoDesc ?? '无描述'}`,
          },
        ],
        temperature: 0.3,
        max_tokens: 200,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      console.error(`[Trending LLM] API error: ${response.status}`);
      return null;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    return data.choices?.[0]?.message?.content?.trim() ?? null;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[Trending LLM] Error generating developer intro: ${errorMessage}`);
    return null;
  }
}

// ============================================
// T012: Batch LLM Processing
// ============================================

/**
 * Generate Chinese introductions for repositories in batches
 * Note: Returns repos with descriptionCn only. Languages are added separately by enrichReposWithLanguages.
 */
export async function generateRepoIntrosBatch(
  repos: TrendingRepoData[]
): Promise<Array<TrendingRepoData & { descriptionCn: string | null }>> {
  const results: Array<TrendingRepoData & { descriptionCn: string | null }> = [];
  const batchSize = TRENDING_CONSTANTS.LLM_BATCH_SIZE;

  console.log(`[Trending] Generating intros for ${repos.length} repos in batches of ${batchSize}`);

  for (let i = 0; i < repos.length; i += batchSize) {
    const batch = repos.slice(i, i + batchSize);

    // Process batch in parallel
    const batchResults = await Promise.all(
      batch.map(async (repo) => {
        const descriptionCn = await generateRepoIntro(repo);
        return {
          ...repo,
          descriptionCn,
        };
      })
    );

    results.push(...batchResults);

    // Small delay between batches to avoid rate limiting
    if (i + batchSize < repos.length) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  const successCount = results.filter((r) => r.descriptionCn).length;
  console.log(`[Trending] Generated ${successCount}/${repos.length} repo intros`);

  return results;
}

/**
 * Generate Chinese introductions for developers in batches
 */
export async function generateDeveloperIntrosBatch(
  developers: TrendingDeveloperData[]
): Promise<EnrichedTrendingDeveloper[]> {
  const results: EnrichedTrendingDeveloper[] = [];
  const batchSize = TRENDING_CONSTANTS.LLM_BATCH_SIZE;

  console.log(
    `[Trending] Generating intros for ${developers.length} developers in batches of ${batchSize}`
  );

  for (let i = 0; i < developers.length; i += batchSize) {
    const batch = developers.slice(i, i + batchSize);

    // Process batch in parallel
    const batchResults = await Promise.all(
      batch.map(async (dev) => {
        const introCn = await generateDeveloperIntro(dev);
        return {
          ...dev,
          introCn,
        };
      })
    );

    results.push(...batchResults);

    // Small delay between batches to avoid rate limiting
    if (i + batchSize < developers.length) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  const successCount = results.filter((r) => r.introCn).length;
  console.log(`[Trending] Generated ${successCount}/${developers.length} developer intros`);

  return results;
}

// ============================================
// Language Statistics Activities
// ============================================

/**
 * Get language color by name (fallback to gray)
 */
function getLanguageColor(language: string): string {
  return LANGUAGE_COLORS[language] ?? '#6e7681';
}

/**
 * Fetch language statistics for a single repository from GitHub API
 */
export async function fetchRepoLanguages(repoFullName: string): Promise<LanguageStat[] | null> {
  const githubToken = process.env.GITHUB_TOKEN;

  try {
    const response = await fetch(`https://api.github.com/repos/${repoFullName}/languages`, {
      headers: {
        Accept: 'application/vnd.github.v3+json',
        'User-Agent': TRENDING_CONSTANTS.GITHUB_USER_AGENT,
        ...(githubToken ? { Authorization: `Bearer ${githubToken}` } : {}),
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      if (response.status === 404) {
        console.log(`[Trending] Repo not found: ${repoFullName}`);
        return null;
      }
      if (response.status === 403) {
        console.warn(`[Trending] Rate limited or forbidden for ${repoFullName}`);
        return null;
      }
      console.error(`[Trending] Failed to fetch languages for ${repoFullName}: ${response.status}`);
      return null;
    }

    const data = (await response.json()) as Record<string, number>;

    // Calculate total bytes
    const totalBytes = Object.values(data).reduce((sum, bytes) => sum + bytes, 0);

    if (totalBytes === 0) {
      return [];
    }

    // Convert to LanguageStat array with percentages
    const stats: LanguageStat[] = Object.entries(data)
      .map(([name, bytes]) => ({
        name,
        bytes,
        percentage: Math.round((bytes / totalBytes) * 1000) / 10, // One decimal place
        color: getLanguageColor(name),
      }))
      .sort((a, b) => b.bytes - a.bytes); // Sort by bytes descending

    return stats;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[Trending] Error fetching languages for ${repoFullName}: ${errorMessage}`);
    return null;
  }
}

/**
 * Fetch language statistics for multiple repositories in batch
 */
export async function fetchRepoLanguagesBatch(
  repos: TrendingRepoData[]
): Promise<Map<string, LanguageStat[] | null>> {
  const results = new Map<string, LanguageStat[] | null>();
  const batchSize = 5; // Concurrent requests
  const delayBetweenBatches = 500; // ms

  console.log(`[Trending] Fetching language stats for ${repos.length} repos`);

  for (let i = 0; i < repos.length; i += batchSize) {
    const batch = repos.slice(i, i + batchSize);

    // Fetch batch in parallel
    const batchResults = await Promise.all(
      batch.map(async (repo) => {
        const languages = await fetchRepoLanguages(repo.repoFullName);
        return { repoFullName: repo.repoFullName, languages };
      })
    );

    // Store results
    for (const result of batchResults) {
      results.set(result.repoFullName, result.languages);
    }

    // Delay between batches to avoid rate limiting
    if (i + batchSize < repos.length) {
      await new Promise((resolve) => setTimeout(resolve, delayBetweenBatches));
    }
  }

  const successCount = Array.from(results.values()).filter((v) => v !== null).length;
  console.log(`[Trending] Fetched language stats: ${successCount}/${repos.length} successful`);

  return results;
}

/**
 * Enrich repos with language statistics
 */
export async function enrichReposWithLanguages(
  repos: (TrendingRepoData & { descriptionCn: string | null })[]
): Promise<EnrichedTrendingRepo[]> {
  const languageMap = await fetchRepoLanguagesBatch(repos);

  return repos.map((repo) => ({
    ...repo,
    languages: languageMap.get(repo.repoFullName) ?? null,
  }));
}

// ============================================
// T013: Job Management Activities
// ============================================

/**
 * Start a new trending fetch job with race condition protection
 */
export async function startTrendingFetchJob(
  dateRange: TrendingDateRange,
  triggeredBy?: string
): Promise<StartTrendingFetchJobResult> {
  // Use transaction with row-level locking to prevent race conditions
  return await db.$transaction(async (tx) => {
    // Check for existing IN_PROGRESS job
    const existingJob = await tx.trendingFetchJob.findFirst({
      where: { status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
    });

    if (existingJob) {
      // Check if job is stale (over 15 minutes)
      const isStale = Date.now() - existingJob.startedAt.getTime() > TRENDING_CONSTANTS.JOB_TIMEOUT;

      if (!isStale) {
        return { jobId: existingJob.id, alreadyRunning: true };
      }

      // Mark stale job as failed
      await tx.trendingFetchJob.update({
        where: { id: existingJob.id },
        data: {
          status: 'FAILED',
          completedAt: new Date(),
          errorMessage: '任务超时（超过 15 分钟）',
        },
      });
    }

    // Create new job
    const newJob = await tx.trendingFetchJob.create({
      data: {
        status: 'IN_PROGRESS',
        dateRange,
        triggeredBy,
      },
    });

    return { jobId: newJob.id, alreadyRunning: false };
  });
}

/**
 * Update trending fetch job status
 */
export async function updateTrendingJobStatus(
  jobId: string,
  status: 'COMPLETED' | 'FAILED',
  repoCount: number,
  devCount: number,
  errorMessage?: string
): Promise<TrendingJobStatusInfo> {
  const job = await db.trendingFetchJob.update({
    where: { id: jobId },
    data: {
      status,
      completedAt: new Date(),
      repoCount,
      devCount,
      errorMessage,
    },
  });

  return {
    id: job.id,
    status: job.status,
    dateRange: job.dateRange,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    repoCount: job.repoCount,
    devCount: job.devCount,
    errorMessage: job.errorMessage,
    triggeredBy: job.triggeredBy,
  };
}

// ============================================
// T014: Data Saving Activity
// ============================================

/**
 * Save trending data to database
 */
export async function saveTrendingData(
  jobId: string,
  dateRange: TrendingDateRange,
  repos: EnrichedTrendingRepo[],
  developers: EnrichedTrendingDeveloper[]
): Promise<{ repoCount: number; devCount: number }> {
  let repoCount = 0;
  let devCount = 0;

  await db.$transaction(async (tx) => {
    // Save repositories
    for (const repo of repos) {
      try {
        await tx.trendingRepo.create({
          data: {
            fetchJobId: jobId,
            repoFullName: repo.repoFullName,
            repoUrl: repo.repoUrl,
            description: repo.description,
            descriptionCn: repo.descriptionCn,
            language: repo.language,
            languageColor: repo.languageColor,
            languages: repo.languages as unknown as Prisma.InputJsonValue,
            stars: repo.stars,
            forks: repo.forks,
            starsToday: repo.starsToday,
            builtBy: repo.builtBy as unknown as Prisma.InputJsonValue,
            dateRange,
            rank: repo.rank,
          },
        });
        repoCount++;
      } catch (error) {
        // Handle unique constraint violation - update instead
        const existing = await tx.trendingRepo.findFirst({
          where: {
            repoFullName: repo.repoFullName,
            dateRange,
            fetchJobId: jobId,
          },
        });

        if (existing) {
          await tx.trendingRepo.update({
            where: { id: existing.id },
            data: {
              stars: repo.stars,
              forks: repo.forks,
              starsToday: repo.starsToday,
              rank: repo.rank,
              descriptionCn: repo.descriptionCn ?? existing.descriptionCn,
            },
          });
          repoCount++;
        } else {
          console.error(`[Trending] Failed to save repo ${repo.repoFullName}:`, error);
        }
      }
    }

    // Save developers
    for (const dev of developers) {
      try {
        await tx.trendingDeveloper.create({
          data: {
            fetchJobId: jobId,
            username: dev.username,
            profileUrl: dev.profileUrl,
            avatarUrl: dev.avatarUrl,
            name: dev.name,
            introCn: dev.introCn,
            sponsorable: dev.sponsorable,
            popularRepo: dev.popularRepo,
            popularRepoUrl: dev.popularRepoUrl,
            popularRepoDesc: dev.popularRepoDesc,
            dateRange,
            rank: dev.rank,
          },
        });
        devCount++;
      } catch (error) {
        // Handle unique constraint violation - update instead
        const existing = await tx.trendingDeveloper.findFirst({
          where: {
            username: dev.username,
            dateRange,
            fetchJobId: jobId,
          },
        });

        if (existing) {
          await tx.trendingDeveloper.update({
            where: { id: existing.id },
            data: {
              rank: dev.rank,
              introCn: dev.introCn ?? existing.introCn,
            },
          });
          devCount++;
        } else {
          console.error(`[Trending] Failed to save developer ${dev.username}:`, error);
        }
      }
    }
  });

  console.log(`[Trending] Saved ${repoCount} repos and ${devCount} developers`);
  return { repoCount, devCount };
}

// ============================================
// Progress Publishing Activity
// ============================================

/**
 * Get the Redis channel name for a trending job's progress events
 */
export function getTrendingProgressChannel(jobId: string): string {
  return `${TRENDING_CONSTANTS.REDIS_CHANNEL_PREFIX}${jobId}`;
}

/**
 * Publish a trending progress event to Redis and persist to database
 */
export async function publishTrendingProgress(input: PublishTrendingProgressInput): Promise<void> {
  const { jobId, userId, type, step, message, detail } = input;

  // Generate unique event ID and timestamp
  const eventId = createId();
  const timestamp = new Date();

  // Build full progress event
  const event: TrendingProgressEvent = {
    id: eventId,
    jobId,
    userId,
    type,
    step,
    message,
    detail,
    timestamp,
  };

  // 1. Publish to Redis (non-blocking, don't fail if Redis is down)
  try {
    const channel = getTrendingProgressChannel(jobId);
    const pub = getRedisPublisher();
    await pub.publish(channel, JSON.stringify(event));
  } catch (error) {
    console.warn(`[Trending Progress] Failed to publish to Redis:`, error);
  }

  // 2. Persist to database (always, for history and reconnection)
  try {
    // Map TypeScript types to Prisma enum values
    const prismaStepStatus = mapTrendingStepStatusToPrisma(step.status);
    const prismaEventType = type;

    await db.trendingProgressEvent.create({
      data: {
        id: eventId,
        jobId,
        userId,
        type: prismaEventType,
        stepName: step.name,
        stepCurrent: step.current,
        stepTotal: step.total,
        stepStatus: prismaStepStatus,
        message,
        detail: detail as Prisma.InputJsonValue | undefined,
        createdAt: timestamp,
      },
    });
  } catch (error) {
    console.error(`[Trending Progress] Failed to persist event to database:`, error);
  }
}

/**
 * Map TypeScript step status to Prisma enum
 */
function mapTrendingStepStatusToPrisma(
  status: TrendingProgressStepStatus
): 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' {
  const mapping: Record<
    TrendingProgressStepStatus,
    'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED'
  > = {
    PENDING: 'PENDING',
    IN_PROGRESS: 'IN_PROGRESS',
    COMPLETED: 'COMPLETED',
    FAILED: 'FAILED',
  };
  return mapping[status];
}

// ============================================
// Cleanup Activity
// ============================================

/**
 * Cleanup stale trending jobs
 */
export async function cleanupStaleTrendingJobs(): Promise<number> {
  const staleThreshold = new Date(Date.now() - TRENDING_CONSTANTS.JOB_TIMEOUT);

  const result = await db.trendingFetchJob.updateMany({
    where: {
      status: 'IN_PROGRESS',
      startedAt: { lt: staleThreshold },
    },
    data: {
      status: 'FAILED',
      completedAt: new Date(),
      errorMessage: '任务超时（超过 15 分钟）',
    },
  });

  return result.count;
}

// ============================================
// Query Activities (for tRPC router)
// ============================================

/**
 * Get latest trending job status
 */
export async function getLatestTrendingJob(): Promise<TrendingJobStatusInfo | null> {
  const job = await db.trendingFetchJob.findFirst({
    orderBy: { startedAt: 'desc' },
  });

  if (!job) {
    return null;
  }

  return {
    id: job.id,
    status: job.status,
    dateRange: job.dateRange,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    repoCount: job.repoCount,
    devCount: job.devCount,
    errorMessage: job.errorMessage,
    triggeredBy: job.triggeredBy,
  };
}
