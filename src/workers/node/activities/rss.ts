/**
 * RSS Feed Activities
 * Feature: Unified Subscription Management - RSS Support
 *
 * Activities for fetching, parsing, and processing RSS feeds
 */

import { createId } from '@paralleldrive/cuid2';
import { getRedisPublisher } from '~/lib/progress-pubsub';
import { db } from '~/server/db';
import type {
  FetchRssFeedResult,
  ProcessedRssItem,
  RssFeedConfig,
  RssFeedItemFromAPI,
  RssFeedMetadata,
  RssPublishProgressInput,
  SaveRssItemsResult,
  StartRssFetchJobResult,
} from '~/temporal/interfaces/rss';
import { SubscriptionSourceType } from '../../../../generated/prisma';

// ============================================
// Constants
// ============================================

const RSS_USER_AGENT = 'GitHub-Sentinel/1.0 (RSS Feed Reader)';
const REQUEST_TIMEOUT = 30000;
const MAX_CONTENT_LENGTH = 50000;
const DASHSCOPE_API_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';

// ============================================
// Helper Functions
// ============================================

/**
 * Get Redis channel name for RSS progress events
 */
export function getRssProgressChannel(jobId: string): string {
  return `source-sync-progress:${jobId}`;
}

/**
 * Parse XML to extract RSS items (simple regex-based parser)
 */
function parseRssFeed(xmlContent: string): {
  items: RssFeedItemFromAPI[];
  metadata: RssFeedMetadata;
} {
  const items: RssFeedItemFromAPI[] = [];

  // Extract metadata
  const titleMatch = xmlContent.match(/<title[^>]*>([^<]+)<\/title>/i);
  const descriptionMatch = xmlContent.match(/<description[^>]*>([^<]+)<\/description>/i);
  const linkMatch = xmlContent.match(/<link[^>]*>([^<]+)<\/link>/i);
  const languageMatch = xmlContent.match(/<language[^>]*>([^<]+)<\/language>/i);
  const lastBuildMatch = xmlContent.match(/<lastBuildDate[^>]*>([^<]+)<\/lastBuildDate>/i);

  const metadata: RssFeedMetadata = {
    title: titleMatch?.[1]?.trim() ?? null,
    description: descriptionMatch?.[1]?.trim() ?? null,
    link: linkMatch?.[1]?.trim() ?? null,
    language: languageMatch?.[1]?.trim() ?? null,
    lastBuildDate: lastBuildMatch?.[1]?.trim() ?? null,
  };

  // Extract items - handle both RSS and Atom formats
  const itemPattern = /<item[^>]*>([\s\S]*?)<\/item>/gi;
  const entryPattern = /<entry[^>]*>([\s\S]*?)<\/entry>/gi;

  let itemMatch: RegExpExecArray | null;

  // Try RSS <item> format
  while ((itemMatch = itemPattern.exec(xmlContent)) !== null) {
    const itemContent = itemMatch[1] ?? '';
    items.push(parseRssItem(itemContent));
  }

  // If no RSS items, try Atom <entry> format
  if (items.length === 0) {
    while ((itemMatch = entryPattern.exec(xmlContent)) !== null) {
      const entryContent = itemMatch[1] ?? '';
      items.push(parseAtomEntry(entryContent));
    }
  }

  return { items, metadata };
}

/**
 * Parse a single RSS item
 */
function parseRssItem(itemContent: string): RssFeedItemFromAPI {
  const guidMatch = itemContent.match(/<guid[^>]*>([^<]+)<\/guid>/i);
  const titleMatch = itemContent.match(
    /<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i
  );
  const linkMatch = itemContent.match(/<link[^>]*>([^<]+)<\/link>/i);
  const contentMatch =
    itemContent.match(
      /<content:encoded[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/content:encoded>/i
    ) ??
    itemContent.match(/<description[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i);
  const pubDateMatch = itemContent.match(/<pubDate[^>]*>([^<]+)<\/pubDate>/i);
  const authorMatch =
    itemContent.match(/<author[^>]*>([^<]+)<\/author>/i) ??
    itemContent.match(/<dc:creator[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/dc:creator>/i);

  // Extract categories
  const categories: string[] = [];
  const categoryPattern = /<category[^>]*>(?:<!\[CDATA\[)?([^<\]]+)(?:\]\]>)?<\/category>/gi;
  let catMatch: RegExpExecArray | null;
  while ((catMatch = categoryPattern.exec(itemContent)) !== null) {
    if (catMatch[1]) categories.push(catMatch[1].trim());
  }

  return {
    guid: guidMatch?.[1]?.trim() ?? linkMatch?.[1]?.trim() ?? createId(),
    title: decodeHtmlEntities(titleMatch?.[1]?.trim() ?? '') ?? '',
    link: linkMatch?.[1]?.trim() ?? '',
    content: contentMatch?.[1]?.trim() ?? null,
    pubDate: pubDateMatch?.[1]?.trim() ?? null,
    author: decodeHtmlEntities(authorMatch?.[1]?.trim() ?? null),
    categories,
  };
}

/**
 * Parse a single Atom entry
 */
function parseAtomEntry(entryContent: string): RssFeedItemFromAPI {
  const idMatch = entryContent.match(/<id[^>]*>([^<]+)<\/id>/i);
  const titleMatch = entryContent.match(
    /<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i
  );
  const linkMatch = entryContent.match(/<link[^>]*href="([^"]+)"[^>]*\/>/i);
  const contentMatch =
    entryContent.match(/<content[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/content>/i) ??
    entryContent.match(/<summary[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/summary>/i);
  const publishedMatch =
    entryContent.match(/<published[^>]*>([^<]+)<\/published>/i) ??
    entryContent.match(/<updated[^>]*>([^<]+)<\/updated>/i);
  const authorMatch = entryContent.match(/<author[^>]*>[\s\S]*?<name[^>]*>([^<]+)<\/name>/i);

  // Extract categories
  const categories: string[] = [];
  const categoryPattern = /<category[^>]*term="([^"]+)"[^>]*\/>/gi;
  let catMatch: RegExpExecArray | null;
  while ((catMatch = categoryPattern.exec(entryContent)) !== null) {
    if (catMatch[1]) categories.push(catMatch[1].trim());
  }

  return {
    guid: idMatch?.[1]?.trim() ?? linkMatch?.[1]?.trim() ?? createId(),
    title: decodeHtmlEntities(titleMatch?.[1]?.trim() ?? '') ?? '',
    link: linkMatch?.[1]?.trim() ?? '',
    content: contentMatch?.[1]?.trim() ?? null,
    pubDate: publishedMatch?.[1]?.trim() ?? null,
    author: decodeHtmlEntities(authorMatch?.[1]?.trim() ?? null),
    categories,
  };
}

/**
 * Decode HTML entities
 */
function decodeHtmlEntities(text: string | null): string | null {
  if (!text) return null;
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

/**
 * Strip HTML tags from content
 */
function stripHtml(html: string | null): string | null {
  if (!html) return null;
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================
// Activities
// ============================================

/**
 * Start a new RSS fetch job
 * Uses transaction to prevent race conditions
 */
export async function startRssFetchJob(
  sourceId: string,
  userId: string
): Promise<StartRssFetchJobResult> {
  // Use transaction to atomically check and create job
  return await db.$transaction(async (tx) => {
    // Check for existing running job within transaction
    const runningJob = await tx.sourceSyncJob.findFirst({
      where: {
        sourceId,
        status: 'IN_PROGRESS',
      },
    });

    if (runningJob) {
      return {
        jobId: runningJob.id,
        alreadyRunning: true,
      };
    }

    // Create new job within same transaction
    const job = await tx.sourceSyncJob.create({
      data: {
        sourceId,
        status: 'IN_PROGRESS',
        startedAt: new Date(),
        triggeredBy: userId,
      },
    });

    return {
      jobId: job.id,
      alreadyRunning: false,
    };
  });
}

/**
 * Fetch RSS feed from URL
 */
export async function fetchRssFeed(
  feedUrl: string,
  etag?: string,
  lastModified?: string
): Promise<FetchRssFeedResult> {
  const headers: Record<string, string> = {
    'User-Agent': RSS_USER_AGENT,
    Accept: 'application/rss+xml, application/xml, text/xml, application/atom+xml',
  };

  if (etag) headers['If-None-Match'] = etag;
  if (lastModified) headers['If-Modified-Since'] = lastModified;

  const response = await fetch(feedUrl, {
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT),
  });

  // Handle 304 Not Modified
  if (response.status === 304) {
    return {
      items: [],
      metadata: { title: null, description: null, link: null, language: null, lastBuildDate: null },
      etag: response.headers.get('etag'),
      lastModified: response.headers.get('last-modified'),
    };
  }

  if (!response.ok) {
    throw new Error(`RSS_FETCH_ERROR: ${response.status} ${response.statusText}`);
  }

  const xmlContent = await response.text();
  const { items, metadata } = parseRssFeed(xmlContent);

  return {
    items,
    metadata,
    etag: response.headers.get('etag'),
    lastModified: response.headers.get('last-modified'),
  };
}

/**
 * Extract full content from article URL (optional)
 */
export async function extractArticleContent(
  url: string,
  selector?: string
): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': RSS_USER_AGENT,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT),
    });

    if (!response.ok) return null;

    const html = await response.text();

    // If selector provided, try to extract with regex (basic implementation)
    if (selector) {
      const selectorRegex = new RegExp(`<${selector}[^>]*>([\\s\\S]*?)<\\/${selector}>`, 'i');
      const match = html.match(selectorRegex);
      if (match?.[1]) {
        const content = stripHtml(match[1]);
        return content?.slice(0, MAX_CONTENT_LENGTH) ?? null;
      }
    }

    // Fallback: extract article or main content
    const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    if (articleMatch?.[1]) {
      const content = stripHtml(articleMatch[1]);
      return content?.slice(0, MAX_CONTENT_LENGTH) ?? null;
    }

    // Try main tag
    const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
    if (mainMatch?.[1]) {
      const content = stripHtml(mainMatch[1]);
      return content?.slice(0, MAX_CONTENT_LENGTH) ?? null;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Process items with LLM for translation and summary
 */
export async function processRssItemsWithLLM(
  items: RssFeedItemFromAPI[],
  config?: RssFeedConfig
): Promise<ProcessedRssItem[]> {
  const apiKey = process.env.DASHSCOPE_API_KEY;
  if (!apiKey) {
    // Return items without LLM processing
    return items.map((item) => ({
      guid: item.guid,
      title: item.title,
      titleCn: null,
      link: item.link,
      content: stripHtml(item.content),
      contentCn: null,
      summaryCn: null,
      pubDate: item.pubDate ? new Date(item.pubDate) : null,
      author: item.author,
      categories: item.categories,
    }));
  }

  const processedItems: ProcessedRssItem[] = [];

  // Process items in batches
  const batchSize = 5;
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);

    const batchPromises = batch.map(async (item) => {
      let titleCn: string | null = null;
      let summaryCn: string | null = null;
      let contentCn: string | null = null;

      const content = stripHtml(item.content);

      // Translate title and generate summary
      if (config?.translateContent !== false || config?.generateSummary !== false) {
        try {
          const prompt = buildRssProcessingPrompt(item.title, content);
          const result = await callDashScopeAPI(prompt, apiKey);

          // Parse result
          const parsed = parseRssLLMResult(result);
          titleCn = parsed.titleCn;
          summaryCn = parsed.summaryCn;
          contentCn = parsed.contentCn;
        } catch (error) {
          console.error(`Failed to process RSS item ${item.guid}:`, error);
        }
      }

      return {
        guid: item.guid,
        title: item.title,
        titleCn,
        link: item.link,
        content,
        contentCn,
        summaryCn,
        pubDate: item.pubDate ? new Date(item.pubDate) : null,
        author: item.author,
        categories: item.categories,
      };
    });

    const batchResults = await Promise.all(batchPromises);
    processedItems.push(...batchResults);
  }

  return processedItems;
}

/**
 * Build LLM prompt for RSS processing
 */
function buildRssProcessingPrompt(title: string, content: string | null): string {
  return `请翻译以下 RSS 文章标题和内容到中文，并生成简短摘要。

标题: ${title}

内容: ${content?.slice(0, 3000) ?? '(无内容)'}

请返回 JSON 格式:
{
  "titleCn": "中文标题",
  "summaryCn": "中文摘要（50-100字）",
  "contentCn": "中文内容摘要（如果原内容较长，只保留关键内容，最多500字）"
}

只返回 JSON，不要其他内容。`;
}

/**
 * Call DashScope API
 */
async function callDashScopeAPI(prompt: string, apiKey: string): Promise<string> {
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
          content: '你是一个技术内容翻译助手，专门翻译技术博客和新闻。',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 1000,
    }),
  });

  if (!response.ok) {
    throw new Error(`LLM_API_ERROR: ${response.status}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  return data.choices?.[0]?.message?.content ?? '';
}

/**
 * Parse LLM result for RSS processing
 */
function parseRssLLMResult(result: string): {
  titleCn: string | null;
  summaryCn: string | null;
  contentCn: string | null;
} {
  try {
    const jsonMatch = result.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return { titleCn: null, summaryCn: null, contentCn: null };
    }

    const parsed = JSON.parse(jsonMatch[0]) as {
      titleCn?: string;
      summaryCn?: string;
      contentCn?: string;
    };

    return {
      titleCn: parsed.titleCn ?? null,
      summaryCn: parsed.summaryCn ?? null,
      contentCn: parsed.contentCn ?? null,
    };
  } catch {
    return { titleCn: null, summaryCn: null, contentCn: null };
  }
}

/**
 * Save processed RSS items to database
 */
export async function saveRssItems(
  sourceId: string,
  jobId: string,
  items: ProcessedRssItem[],
  feedMetadata: RssFeedMetadata,
  etag: string | null
): Promise<SaveRssItemsResult> {
  let savedCount = 0;
  let updatedCount = 0;

  // Upsert RssFeed record
  await db.rssFeed.upsert({
    where: { sourceId },
    create: {
      sourceId,
      feedUrl: '', // Will be updated
      feedTitle: feedMetadata.title,
      feedDescription: feedMetadata.description,
      etag,
    },
    update: {
      feedTitle: feedMetadata.title,
      feedDescription: feedMetadata.description,
      etag,
    },
  });

  // Get feed record for foreign key
  const feed = await db.rssFeed.findUnique({ where: { sourceId } });
  if (!feed) {
    throw new Error('Failed to create/find RSS feed record');
  }

  // Save items
  for (const item of items) {
    const existing = await db.rssFeedItem.findFirst({
      where: {
        feedId: feed.id,
        guid: item.guid,
      },
    });

    if (existing) {
      // Update existing item
      await db.rssFeedItem.update({
        where: { id: existing.id },
        data: {
          title: item.title,
          titleCn: item.titleCn,
          link: item.link,
          content: item.content,
          contentCn: item.contentCn,
          summaryCn: item.summaryCn,
          pubDate: item.pubDate,
        },
      });
      updatedCount++;
    } else {
      // Create new item
      await db.rssFeedItem.create({
        data: {
          feedId: feed.id,
          guid: item.guid,
          title: item.title,
          titleCn: item.titleCn,
          link: item.link,
          content: item.content,
          contentCn: item.contentCn,
          summaryCn: item.summaryCn,
          pubDate: item.pubDate,
        },
      });
      savedCount++;
    }
  }

  // Update job status
  await db.sourceSyncJob.update({
    where: { id: jobId },
    data: {
      itemCount: savedCount + updatedCount,
    },
  });

  return { savedCount, updatedCount };
}

/**
 * Update job status
 */
export async function updateRssJobStatus(
  jobId: string,
  status: 'COMPLETED' | 'FAILED' | 'CANCELLED',
  itemCount: number,
  errorMessage?: string
): Promise<void> {
  await db.sourceSyncJob.update({
    where: { id: jobId },
    data: {
      status,
      completedAt: new Date(),
      itemCount,
      errorMessage,
    },
  });

  // Update source lastSyncAt if successful
  if (status === 'COMPLETED') {
    const job = await db.sourceSyncJob.findUnique({
      where: { id: jobId },
      select: { sourceId: true },
    });

    if (job) {
      await db.subscriptionSource.update({
        where: { id: job.sourceId },
        data: { lastSyncAt: new Date() },
      });
    }
  }
}

/**
 * Publish progress event to Redis
 */
export async function publishRssProgress(input: RssPublishProgressInput): Promise<void> {
  const eventId = createId();
  const timestamp = new Date();

  const event = {
    id: eventId,
    jobId: input.jobId,
    sourceId: input.sourceId,
    userId: input.userId,
    type: input.type,
    step: input.step,
    message: input.message,
    detail: input.detail,
    timestamp,
  };

  // Publish to Redis
  const channel = getRssProgressChannel(input.jobId);
  const redis = getRedisPublisher();
  await redis.publish(channel, JSON.stringify(event));

  // Persist to database
  await db.sourceProgressEvent.create({
    data: {
      id: eventId,
      jobId: input.jobId,
      userId: input.userId,
      type: input.type,
      stepName: input.step.name,
      stepCurrent: input.step.current,
      stepTotal: input.step.total,
      stepStatus: input.step.status,
      message: input.message,
      detail: input.detail as object | undefined,
      createdAt: timestamp,
    },
  });
}

// ============================================
// Daily Sync Activities
// ============================================

/**
 * Get all active RSS subscription sources for daily sync
 */
export async function getActiveRssSources(): Promise<
  Array<{
    id: string;
    name: string;
    sourceUrl: string;
    config: RssFeedConfig | null;
    userId: string;
  }>
> {
  const sources = await db.subscriptionSource.findMany({
    where: {
      type: SubscriptionSourceType.RSS_FEED,
      status: 'ACTIVE',
    },
    select: {
      id: true,
      name: true,
      sourceUrl: true,
      config: true,
    },
  });

  // RSS sources don't have a direct userId, use 'system' for scheduled syncs
  return sources.map((source) => ({
    id: source.id,
    name: source.name,
    sourceUrl: source.sourceUrl,
    config: source.config as RssFeedConfig | null,
    userId: 'system',
  }));
}
