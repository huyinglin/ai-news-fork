# Research: Hacker News 热点新闻聚合器

**Date**: 2026-01-05
**Feature**: 005-hackernews-aggregator

## 1. Hacker News API 集成策略

### Decision
使用 Hacker News 官方 Firebase API 获取热门故事列表和详情，通过原生 fetch 调用。

### Rationale
- 官方 API 无速率限制，稳定可靠
- Firebase realtime database 格式，响应快速
- 不需要认证，降低集成复杂度
- 数据字段齐全（title, url, score, by, time, descendants）

### API Endpoints
| 功能 | Endpoint | 说明 |
|------|----------|------|
| 热门故事 ID | `GET /v0/topstories.json` | 返回前 500 个热门故事 ID 数组 |
| 故事详情 | `GET /v0/item/{id}.json` | 返回单条故事详情 |
| 最佳故事 | `GET /v0/beststories.json` | 返回最佳故事 ID 数组 |

### Implementation Pattern
```typescript
// hackerNews.ts Activity
const HN_API_BASE = 'https://hacker-news.firebaseio.com/v0';

export async function fetchTopStoryIds(): Promise<number[]> {
  const response = await fetch(`${HN_API_BASE}/topstories.json`);
  const ids = await response.json();
  return ids.slice(0, 100); // 获取前 100 条
}

export async function fetchStoryDetail(id: number): Promise<HNStory> {
  const response = await fetch(`${HN_API_BASE}/item/${id}.json`);
  return response.json();
}
```

### Alternatives Considered
- **Algolia HN API**: 提供搜索能力，但不适合热门列表抓取
- **第三方封装库**: 增加依赖，官方 API 足够简单

---

## 2. 网页内容抓取策略

### Decision
使用 cheerio + node-fetch 抓取新闻原文内容，单条超时 10 秒。

### Rationale
- cheerio 是轻量级 HTML 解析库，无需 headless browser
- 大多数新闻网站不需要 JavaScript 渲染
- 10 秒超时平衡成功率和整体处理时间

### Implementation Pattern
```typescript
// hackerNews.ts Activity
import * as cheerio from 'cheerio';

export async function fetchArticleContent(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; GitHubSentinel/1.0)'
      }
    });

    const html = await response.text();
    const $ = cheerio.load(html);

    // 移除脚本、样式等
    $('script, style, nav, header, footer, aside').remove();

    // 提取主要内容
    const content = $('article, main, .content, .post-content, .entry-content')
      .first()
      .text()
      .trim();

    return content || $('body').text().slice(0, 5000);
  } catch (error) {
    return null; // 抓取失败返回 null
  } finally {
    clearTimeout(timeout);
  }
}
```

### Error Handling
- 超时: 返回 null，使用 HN 提供的 text 字段（如有）
- 付费墙: 返回 null，标记为"原文不可用"
- 非 HTML 响应: 跳过内容抓取

### Alternatives Considered
- **Puppeteer/Playwright**: 功能强大但资源消耗大
- **Mozilla Readability**: 可选用于更好的正文提取

---

## 3. LLM 摘要生成策略

### Decision
复用现有 Node Worker LLM 集成（阿里云百炼 DashScope），生成 100-200 字摘要。

### Rationale
- 复用项目现有 LLM 配置，无需额外接入
- qwen-max 支持中英文，适合技术内容
- 批量处理优化成本

### Implementation Pattern
```typescript
// hackerNews.ts Activity
import OpenAI from 'openai';

const client = new OpenAI({
  apiKey: process.env.DASHSCOPE_API_KEY,
  baseURL: process.env.DASHSCOPE_BASE_PATH
});

export async function generateSummary(
  title: string,
  content: string
): Promise<string> {
  const prompt = `请为以下技术文章生成一个简洁的中文摘要（100-200字）：

标题：${title}

内容：
${content.slice(0, 3000)}

要求：
1. 突出文章的核心观点和技术要点
2. 使用简洁专业的语言
3. 保持客观中立的描述`;

  const response = await client.chat.completions.create({
    model: 'qwen-max',
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 500,
    temperature: 0.3
  });

  return response.choices[0]?.message?.content ?? '';
}
```

### Batch Processing
- 每次处理 100 条故事
- 并发限制 5 条同时处理
- 单条摘要生成 <5 秒

---

## 4. LLM 热度排序策略

### Decision
使用 LLM 综合评估 HN 分数 + 内容质量进行热度排序。

### Rationale
- HN 分数反映社区关注度
- LLM 分析补充内容的技术深度和实用性
- 综合排序提供更有价值的筛选

### Implementation Pattern
```typescript
// hackerNews.ts Activity
interface StoryForRanking {
  id: number;
  title: string;
  summary: string;
  hnScore: number;
}

export async function rankStoriesByRelevance(
  stories: StoryForRanking[]
): Promise<StoryForRanking[]> {
  const prompt = `请对以下技术新闻进行热度排序，返回排序后的 ID 列表。

排序因素（按权重）：
1. HN 分数（30%）
2. 技术深度（25%）
3. 实用性（25%）
4. 时效性（20%）

新闻列表：
${stories.map(s => `ID: ${s.id}, 标题: ${s.title}, HN分数: ${s.hnScore}, 摘要: ${s.summary.slice(0, 100)}`).join('\n')}

请只返回 JSON 格式的 ID 数组，如 [1, 5, 3, 2, 4]`;

  const response = await client.chat.completions.create({
    model: 'qwen-max',
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 500,
    temperature: 0.1
  });

  const rankedIds = JSON.parse(response.choices[0]?.message?.content ?? '[]');

  // 按排序结果重排并取 Top 50
  const idToStory = new Map(stories.map(s => [s.id, s]));
  return rankedIds
    .map((id: number) => idToStory.get(id))
    .filter(Boolean)
    .slice(0, 50);
}
```

### Fallback Strategy
- LLM 不可用时，直接使用 HN 分数排序
- 解析失败时，保持原始顺序

---

## 5. Temporal Workflow 设计

### Decision
创建 `hnFetchWorkflow` 处理完整的抓取流程，复用现有 Temporal 基础设施。

### Rationale
- 抓取流程 >10 秒，需要持久化执行
- Temporal 提供重试、监控、可视化能力
- 与现有 GitHub Sentinel 架构一致

### Workflow Design
```typescript
// workflows/hn-fetch.ts
import { proxyActivities } from '@temporalio/workflow';
import type * as hnActivities from '../workers/node/activities/hackerNews';

const activities = proxyActivities<typeof hnActivities>({
  startToCloseTimeout: '10 minutes',
  retry: { maximumAttempts: 3 }
});

export async function hnFetchWorkflow(jobId: string): Promise<void> {
  // 1. 获取热门故事 ID
  const storyIds = await activities.fetchTopStoryIds();

  // 2. 批量获取故事详情
  const stories = await activities.fetchStoryDetails(storyIds);

  // 3. 抓取原文内容（并发限制）
  const storiesWithContent = await activities.fetchArticleContents(stories);

  // 4. LLM 生成摘要
  const storiesWithSummary = await activities.generateSummaries(storiesWithContent);

  // 5. LLM 热度排序
  const rankedStories = await activities.rankStories(storiesWithSummary);

  // 6. 保存到数据库
  await activities.saveStories(rankedStories, jobId);

  // 7. 更新任务状态
  await activities.updateJobStatus(jobId, 'COMPLETED');
}
```

### Scheduling
- 使用 Temporal Schedules 配置定时抓取
- 支持每天/每4小时/每8小时频率
- 全局配置存储在数据库中

---

## 6. 并发控制策略

### Decision
使用分布式锁防止并发抓取，通过数据库状态检查实现。

### Rationale
- 避免多用户同时触发导致重复抓取
- 数据库锁简单可靠
- 与现有基础设施一致

### Implementation Pattern
```typescript
// hackerNews.ts Activity
export async function startFetchJob(): Promise<{ jobId: string; alreadyRunning: boolean }> {
  // 检查是否有进行中的任务
  const runningJob = await db.hNFetchJob.findFirst({
    where: { status: 'IN_PROGRESS' }
  });

  if (runningJob) {
    return { jobId: runningJob.id, alreadyRunning: true };
  }

  // 创建新任务
  const job = await db.hNFetchJob.create({
    data: {
      status: 'IN_PROGRESS',
      startedAt: new Date()
    }
  });

  return { jobId: job.id, alreadyRunning: false };
}
```

---

## 7. 数据去重策略

### Decision
基于 HN Story ID 进行去重，更新已存在的故事数据。

### Rationale
- HN Story ID 是全局唯一标识
- 同一故事可能在多次抓取中出现
- 更新策略确保数据最新

### Implementation Pattern
```typescript
// Prisma upsert
await db.hackerNewsItem.upsert({
  where: { hnStoryId: story.id },
  update: {
    hnScore: story.score,
    commentCount: story.descendants,
    hotRank: newRank
  },
  create: {
    hnStoryId: story.id,
    title: story.title,
    url: story.url,
    content: extractedContent,
    summary: generatedSummary,
    hnScore: story.score,
    commentCount: story.descendants,
    hnPublishedAt: new Date(story.time * 1000),
    hotRank: newRank
  }
});
```

---

## Summary

所有技术选型均已确认，无需进一步澄清：

| 领域 | 选型 | 状态 |
|------|------|------|
| HN API 集成 | 官方 Firebase API | ✅ 确认 |
| 网页内容抓取 | cheerio + fetch (10s 超时) | ✅ 确认 |
| LLM 摘要生成 | 阿里云百炼 qwen-max | ✅ 确认 |
| 热度排序 | LLM 综合评估 | ✅ 确认 |
| Workflow 编排 | Temporal TypeScript SDK | ✅ 确认 |
| 并发控制 | 数据库状态锁 | ✅ 确认 |
| 数据去重 | HN Story ID + upsert | ✅ 确认 |
