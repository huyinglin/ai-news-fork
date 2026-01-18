/**
 * Source Type Detection Activity
 * Feature: Unified Subscription Management
 *
 * Detects subscription source type from URL or keyword input
 * Uses quick pattern matching first, then falls back to LLM for complex cases
 */

import type { SubscriptionSourceType } from '../../../../generated/prisma';

// ============================================
// Types
// ============================================

export interface DetectSourceTypeInput {
  input: string;
}

export interface DetectSourceTypeOutput {
  detectedType: SubscriptionSourceType;
  confidence: number; // 0-1
  extractedInfo: ExtractedSourceInfo;
  reasoning: string;
}

export interface ExtractedSourceInfo {
  /** Normalized URL (for URL inputs) */
  normalizedUrl?: string;
  /** Platform-specific ID (e.g., GitHub owner/repo, YouTube channel ID) */
  sourceId?: string;
  /** Display name */
  name?: string;
  /** Additional metadata */
  metadata?: Record<string, string>;
}

// ============================================
// Pattern Matching Rules
// ============================================

interface PatternRule {
  type: SubscriptionSourceType;
  patterns: RegExp[];
  extractor: (input: string, match: RegExpMatchArray) => ExtractedSourceInfo;
}

const PATTERN_RULES: PatternRule[] = [
  // GitHub Repository: github.com/{owner}/{repo}
  {
    type: 'GITHUB_REPO',
    patterns: [
      /github\.com\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_.-]+)/i,
      /^([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_.-]+)$/,
    ],
    extractor: (_input, match) => ({
      normalizedUrl: `https://github.com/${match[1]}/${match[2]?.replace(/\.git$/, '')}`,
      sourceId: `${match[1]}/${match[2]?.replace(/\.git$/, '')}`,
      name: `${match[1]}/${match[2]?.replace(/\.git$/, '')}`,
    }),
  },

  // YouTube Channel: youtube.com/@handle or /channel/UCxxx
  {
    type: 'YOUTUBE_CHANNEL',
    patterns: [
      /youtube\.com\/@([a-zA-Z0-9_-]+)/i,
      /youtube\.com\/channel\/(UC[a-zA-Z0-9_-]+)/i,
      /youtube\.com\/c\/([a-zA-Z0-9_-]+)/i,
      /^@([a-zA-Z0-9_-]+)$/,
    ],
    extractor: (_input, match) => {
      const handle = match[1] ?? '';
      const isChannelId = handle.startsWith('UC');
      return {
        normalizedUrl: isChannelId
          ? `https://www.youtube.com/channel/${handle}`
          : `https://www.youtube.com/@${handle}`,
        sourceId: handle,
        name: isChannelId ? handle : `@${handle}`,
      };
    },
  },

  // RSS Feed: .rss, .xml, /feed, /rss endings
  {
    type: 'RSS_FEED',
    patterns: [
      /^https?:\/\/.*\.(rss|xml|atom)(\?.*)?$/i,
      /^https?:\/\/.*\/(feed|rss|atom)(\/.*)?(\?.*)?$/i,
      /^https?:\/\/feeds\./i,
    ],
    extractor: (input) => {
      const url = new URL(input);
      return {
        normalizedUrl: input,
        sourceId: url.hostname + url.pathname,
        name: url.hostname,
      };
    },
  },

  // arXiv: arxiv.org or arxiv keywords
  {
    type: 'ARXIV',
    patterns: [/arxiv\.org/i, /^arxiv$/i, /^arxiv\s+(papers?|ml|ai|cs)/i],
    extractor: (_input) => ({
      normalizedUrl: 'https://arxiv.org',
      sourceId: 'arxiv',
      name: 'arXiv',
    }),
  },
];

// Keyword patterns for non-URL inputs
const KEYWORD_PATTERNS: { type: SubscriptionSourceType; keywords: RegExp[] }[] = [
  {
    type: 'HACKER_NEWS',
    keywords: [
      /^hacker\s*news$/i,
      /^hn$/i,
      /^hackernews$/i,
      /^y\s*combinator\s*news$/i,
      /^ycombinator$/i,
    ],
  },
  {
    type: 'ARXIV',
    keywords: [
      /^arxiv$/i,
      /^arxiv\s+(papers?|weekly|daily)/i,
      /^(ml|ai|machine\s*learning)\s*papers?$/i,
      /^(cs|computer\s*science)\s*papers?$/i,
    ],
  },
  {
    type: 'GITHUB_REPO',
    keywords: [/^github$/i, /^gh$/i],
  },
  {
    type: 'YOUTUBE_CHANNEL',
    keywords: [/^youtube$/i, /^yt$/i],
  },
];

// ============================================
// Quick Pattern Matching
// ============================================

function quickPatternMatch(input: string): DetectSourceTypeOutput | null {
  const trimmedInput = input.trim();

  // Try URL-based pattern matching first
  for (const rule of PATTERN_RULES) {
    for (const pattern of rule.patterns) {
      const match = trimmedInput.match(pattern);
      if (match) {
        try {
          const extractedInfo = rule.extractor(trimmedInput, match);
          return {
            detectedType: rule.type,
            confidence: 0.95,
            extractedInfo,
            reasoning: `Matched pattern for ${rule.type}`,
          };
        } catch {
          // Extraction failed, continue to next pattern
        }
      }
    }
  }

  // Try keyword matching
  for (const kwRule of KEYWORD_PATTERNS) {
    for (const keyword of kwRule.keywords) {
      if (keyword.test(trimmedInput)) {
        return {
          detectedType: kwRule.type,
          confidence: 0.9,
          extractedInfo: {
            name: trimmedInput,
          },
          reasoning: `Matched keyword for ${kwRule.type}`,
        };
      }
    }
  }

  return null;
}

// ============================================
// LLM Detection
// ============================================

const DASHSCOPE_API_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';

const LLM_SYSTEM_PROMPT = `你是一个订阅源分类器。分析用户输入，判断它属于哪种数据源类型。

支持的类型：
- GITHUB_REPO: GitHub 仓库，格式如 github.com/{owner}/{repo} 或 owner/repo
- YOUTUBE_CHANNEL: YouTube 频道，格式如 youtube.com/@handle 或 /channel/UCxxx
- HACKER_NEWS: Hacker News 热门新闻，关键词包括 "hacker news", "HN", "ycombinator"
- ARXIV: arXiv 学术论文，关键词包括 "arxiv", "ml papers", "ai papers"
- RSS_FEED: RSS/Atom 订阅源，通常以 .rss, .xml, /feed, /atom 结尾

分析用户输入，返回 JSON 格式：
{
  "detectedType": "类型名称",
  "confidence": 0.0-1.0 之间的置信度,
  "extractedInfo": {
    "normalizedUrl": "规范化的 URL（如果适用）",
    "sourceId": "平台特定 ID",
    "name": "显示名称"
  },
  "reasoning": "判断理由（简短说明）"
}

如果无法确定类型，返回 confidence 为 0，detectedType 为空字符串。
只返回 JSON，不要其他内容。`;

async function detectWithLLM(input: string): Promise<DetectSourceTypeOutput> {
  const apiKey = process.env.DASHSCOPE_API_KEY;

  if (!apiKey) {
    throw new Error('CONFIG_ERROR: DASHSCOPE_API_KEY not configured');
  }

  const response = await fetch(DASHSCOPE_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'qwen-plus',
      messages: [
        { role: 'system', content: LLM_SYSTEM_PROMPT },
        { role: 'user', content: `请分析以下输入：\n\n${input}` },
      ],
      temperature: 0.3,
      max_tokens: 500,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API_ERROR: ${response.status} - ${errorText}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };

  if (data.error) {
    throw new Error(`API_ERROR: ${data.error.message}`);
  }

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('API_ERROR: Empty response from API');
  }

  try {
    // Extract JSON from response (handle markdown code blocks)
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('No JSON found in response');
    }

    const parsed = JSON.parse(jsonMatch[0]) as {
      detectedType?: string;
      confidence?: number;
      extractedInfo?: ExtractedSourceInfo;
      reasoning?: string;
    };

    // Validate and normalize the response
    const validTypes: SubscriptionSourceType[] = [
      'GITHUB_REPO',
      'YOUTUBE_CHANNEL',
      'HACKER_NEWS',
      'ARXIV',
      'RSS_FEED',
    ];

    const detectedType = validTypes.includes(parsed.detectedType as SubscriptionSourceType)
      ? (parsed.detectedType as SubscriptionSourceType)
      : 'RSS_FEED'; // Default fallback

    return {
      detectedType,
      confidence: Math.min(1, Math.max(0, parsed.confidence ?? 0.5)),
      extractedInfo: parsed.extractedInfo ?? { name: input },
      reasoning: parsed.reasoning ?? 'LLM detection',
    };
  } catch (_parseError) {
    // If parsing fails, return low confidence result
    return {
      detectedType: 'RSS_FEED',
      confidence: 0.3,
      extractedInfo: { name: input },
      reasoning: 'Failed to parse LLM response, using default',
    };
  }
}

// ============================================
// Main Activity Function
// ============================================

/**
 * Detect subscription source type from URL or keyword input
 *
 * Flow:
 * 1. Try quick pattern matching (high confidence, fast)
 * 2. Fall back to LLM detection (lower confidence, slower)
 */
export async function detectSourceType(
  input: DetectSourceTypeInput
): Promise<DetectSourceTypeOutput> {
  const userInput = input.input.trim();

  if (!userInput) {
    throw new Error('INPUT_ERROR: Empty input');
  }

  // Try quick pattern matching first
  const quickResult = quickPatternMatch(userInput);
  if (quickResult) {
    return quickResult;
  }

  // Fall back to LLM detection
  return detectWithLLM(userInput);
}

/**
 * Validate if a URL is accessible (for RSS feeds)
 */
export async function validateSourceUrl(url: string): Promise<{
  isValid: boolean;
  error?: string;
  metadata?: {
    title?: string;
    description?: string;
    contentType?: string;
  };
}> {
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      headers: {
        'User-Agent': 'GitHub-Sentinel/1.0 (RSS Feed Validator)',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return {
        isValid: false,
        error: `HTTP ${response.status}: ${response.statusText}`,
      };
    }

    const contentType = response.headers.get('content-type') ?? '';

    return {
      isValid: true,
      metadata: {
        contentType,
      },
    };
  } catch (error) {
    return {
      isValid: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
