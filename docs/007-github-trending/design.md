# GitHub Trending 功能技术设计文档

## 1. 功能概述

新增 GitHub Trending 内容获取功能：
- 每天自动获取 GitHub Trending 更新（GitHub 通常在 UTC 时间更新）
- 支持手动立即获取
- 获取 Repositories 和 Developers 两种数据
- 支持 Daily/Weekly/Monthly 时间范围选择
- 支持可配置的编程语言过滤
- LLM 生成中文介绍
- 美观的卡片式 UI 展示

## 2. 技术架构

### 2.1 整体架构图

```
┌─────────────┐
│  Next.js    │  /trending 页面
│  Frontend   │  TrendingList, RepoCard, DeveloperCard, ProgressPanel
└──────┬──────┘
       │ tRPC
       ↓
┌─────────────────────────────────────┐
│  tRPC Router (trending.ts)          │
│  - listRepos, listDevelopers        │
│  - triggerFetch, cancelJob          │
│  - subscribeProgress                │
│  - getSettings, updateSettings      │
└──────┬──────────────────────────────┘
       │
       ↓
┌─────────────────────────────────────┐
│  Temporal Workflow                  │
│  trendingFetchWorkflow              │
│  - 获取 Trending Repos              │
│  - 获取 Trending Developers         │
│  - LLM 生成中文介绍                  │
│  - 支持信号取消                      │
└──────┬──────────────────────────────┘
       │
       ↓
┌─────────────────────────────────────┐
│  Worker Activities                  │
│  - fetchTrendingRepos               │
│  - fetchTrendingDevelopers          │
│  - generateChineseIntro (LLM)       │
│  - publishProgress                  │
│  - saveTrendingData                 │
└─────────────────────────────────────┘
```

### 2.2 数据流

1. 用户点击「立即获取」按钮
2. 前端调用 `triggerFetch` mutation
3. tRPC Router 启动 Temporal Workflow
4. Workflow 依次执行 Activities：
   - 抓取 GitHub Trending 仓库
   - 抓取 GitHub Trending 开发者
   - 批量调用 LLM 生成中文介绍
   - 保存数据到数据库
5. 每个步骤通过 Redis Pub/Sub 推送进度
6. 前端通过 tRPC Subscription 实时显示进度

## 3. 数据来源

### 3.1 GitHub Trending

GitHub Trending 没有官方 API，采用混合抓取策略。

**数据源 URL**:
- 仓库: `https://github.com/trending/{language}?since={dateRange}`
- 开发者: `https://github.com/trending/developers/{language}?since={dateRange}`

### 3.2 抓取策略（混合方案）

```typescript
/**
 * 混合抓取策略
 * 主方案：直接 HTTP + Cheerio（快速、免费）
 * 备用方案：Firecrawl（当直接请求失败时）
 */
async function fetchTrendingRepos(
  dateRange: string,
  language?: string
): Promise<TrendingRepo[]> {
  const url = buildTrendingUrl(dateRange, language);

  // 方案1：直接 HTTP + Cheerio
  try {
    const html = await fetchWithRetry(url, {
      headers: {
        'User-Agent': GITHUB_USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      timeout: 10000,
    });
    const repos = parseWithCheerio(html);
    if (repos.length > 0) return repos;
    console.warn('Cheerio parsed 0 repos, trying Firecrawl');
  } catch (error) {
    console.warn('Direct fetch failed, trying Firecrawl:', error);
  }

  // 方案2：Firecrawl 降级
  try {
    const result = await firecrawl.scrape(url, { formats: ['html'] });
    return parseWithCheerio(result.html);
  } catch (error) {
    throw new FetchError('All fetch methods failed', { cause: error });
  }
}
```

**方案对比**:

| 维度 | Cheerio 直接解析 | Firecrawl |
|------|-----------------|-----------|
| 速度 | 快（~200ms） | 较慢（~2-3s） |
| 依赖 | 无外部服务 | 需要 Firecrawl 服务 |
| 成本 | 免费 | API 调用费用 |
| 反爬处理 | 需自行处理 | 内置反爬能力 |
| 稳定性 | HTML 变更需更新选择器 | 更好的适应性 |

### 3.3 请求重试与限流

```typescript
async function fetchWithRetry(
  url: string,
  options: FetchOptions,
  maxRetries = 3
): Promise<string> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(url, options);

      // 处理 429 Rate Limit
      if (response.status === 429) {
        const retryAfter = response.headers.get('Retry-After') || '60';
        const waitTime = parseInt(retryAfter) * 1000;
        console.warn(`Rate limited, waiting ${waitTime}ms`);
        await sleep(waitTime);
        continue;
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return await response.text();
    } catch (error) {
      if (attempt === maxRetries - 1) throw error;
      // 指数退避
      await sleep(Math.pow(2, attempt) * 1000);
    }
  }
  throw new Error('Max retries exceeded');
}
```

### 3.4 数据更新时机

- GitHub Trending 大约在 UTC 00:00-02:00 更新
- 自动获取时间：每天 UTC 02:00（北京时间 10:00）
- 支持手动触发立即获取

## 4. 数据模型

### 4.1 增强的数据结构

```typescript
// src/temporal/interfaces/trending.ts

// 仓库数据 - 增强解析内容
export interface TrendingRepoData {
  repoFullName: string;         // "facebook/react"
  repoUrl: string;
  description: string | null;
  descriptionCn: string | null;
  descriptionCnSource: 'llm' | 'fallback' | null; // 来源追踪
  language: string | null;
  languageColor: string | null; // 语言颜色 "#f1e05a"
  stars: number;
  forks: number;
  starsToday: number;           // 今日新增 stars
  builtBy: {                    // 贡献者列表
    username: string;
    avatar: string;
    profileUrl: string;
  }[];
}

// 开发者数据 - 增强解析内容
export interface TrendingDeveloperData {
  username: string;
  name: string | null;
  profileUrl: string;
  avatarUrl: string;
  introCn: string | null;
  introCnSource: 'llm' | 'fallback' | null;
  popularRepo: {
    name: string;
    description: string | null;
    url: string;
  } | null;
  sponsorable: boolean;         // 是否可赞助
}
```

### 4.2 Prisma Schema

```prisma
// 全局设置
model TrendingGlobalSettings {
  id               String   @id @default("singleton")
  languages        String[] @default([]) // 空数组表示所有语言
  autoFetchEnabled Boolean  @default(true)
  lastFetchedAt    DateTime?
  nextScheduledAt  DateTime?
  updatedAt        DateTime @updatedAt
}

// 抓取任务
model TrendingFetchJob {
  id           String              @id @default(cuid())
  status       TrendingJobStatus   @default(IN_PROGRESS)
  dateRange    TrendingDateRange   @default(DAILY)
  startedAt    DateTime            @default(now())
  completedAt  DateTime?
  repoCount    Int                 @default(0)
  devCount     Int                 @default(0)
  errorMessage String?
  triggeredBy  String?
  repos        TrendingRepo[]
  developers   TrendingDeveloper[]
  events       TrendingProgressEvent[]

  @@index([status])
  @@index([startedAt])
}

// Trending 仓库
model TrendingRepo {
  id                  String            @id @default(cuid())
  repoFullName        String
  repoUrl             String
  description         String?
  descriptionCn       String?
  descriptionCnSource String?           // 'llm' | 'fallback'
  language            String?
  languageColor       String?
  stars               Int               @default(0)
  forks               Int               @default(0)
  starsToday          Int               @default(0)
  builtBy             Json?
  dateRange           TrendingDateRange
  rank                Int               @default(0)
  fetchedAt           DateTime          @default(now())
  fetchJobId          String?
  fetchJob            TrendingFetchJob? @relation(fields: [fetchJobId], references: [id])

  @@unique([repoFullName, dateRange, fetchJobId])
  @@index([dateRange, fetchedAt])
  @@index([language])
  @@index([rank])
}

// Trending 开发者
model TrendingDeveloper {
  id              String            @id @default(cuid())
  username        String
  profileUrl      String
  avatarUrl       String?
  name            String?
  introCn         String?
  introCnSource   String?           // 'llm' | 'fallback'
  popularRepo     String?
  popularRepoDesc String?
  popularRepoUrl  String?
  sponsorable     Boolean           @default(false)
  dateRange       TrendingDateRange
  rank            Int               @default(0)
  fetchedAt       DateTime          @default(now())
  fetchJobId      String?
  fetchJob        TrendingFetchJob? @relation(fields: [fetchJobId], references: [id])

  @@unique([username, dateRange, fetchJobId])
  @@index([dateRange, fetchedAt])
  @@index([rank])
}

// 进度事件
model TrendingProgressEvent {
  id         String                     @id @default(cuid())
  jobId      String
  userId     String
  type       TrendingProgressEventType
  stepName   String?
  stepCurrent Int?
  stepTotal  Int?
  stepStatus TrendingProgressStepStatus?
  message    String
  detail     Json?
  createdAt  DateTime                   @default(now())
  job        TrendingFetchJob           @relation(fields: [jobId], references: [id])

  @@index([jobId, createdAt])
  @@index([userId, createdAt])
}

enum TrendingJobStatus {
  IN_PROGRESS
  COMPLETED
  FAILED
}

enum TrendingDateRange {
  DAILY
  WEEKLY
  MONTHLY
}

enum TrendingProgressEventType {
  STARTED
  FETCHING_REPOS
  FETCHING_DEVELOPERS
  GENERATING_INTRO
  SAVING
  COMPLETED
  FAILED
  CANCELLED
}

enum TrendingProgressStepStatus {
  PENDING
  IN_PROGRESS
  COMPLETED
  FAILED
}
```

## 5. 后端实现

### 5.1 Temporal Workflow（支持取消）

**文件**: `src/temporal/workflows.ts`

```typescript
import {
  proxyActivities,
  setHandler,
  defineSignal,
  CancellationScope,
  sleep,
} from '@temporalio/workflow';

// 定义取消信号
export const cancelTrendingSignal = defineSignal('cancelTrending');

export async function trendingFetchWorkflow(
  params: TrendingFetchParams
): Promise<TrendingFetchResult> {
  let isCancelled = false;

  // 注册取消信号处理器
  setHandler(cancelTrendingSignal, () => {
    isCancelled = true;
  });

  // Step 1: 开始任务（使用事务 + 分布式锁）
  const { jobId, alreadyRunning } = await startTrendingFetchJob(params);
  if (alreadyRunning) return { success: false, reason: 'already_running' };

  try {
    // Step 2: 获取 Trending Repos
    if (isCancelled) return handleCancellation(jobId);
    await publishTrendingProgress(jobId, 'FETCHING_REPOS', '正在获取热门仓库...');
    const repos = await fetchTrendingRepos(params.dateRange, params.languages);

    // Step 3: 获取 Trending Developers
    if (isCancelled) return handleCancellation(jobId);
    await publishTrendingProgress(jobId, 'FETCHING_DEVELOPERS', '正在获取热门开发者...');
    const developers = await fetchTrendingDevelopers(params.dateRange);

    // Step 4: LLM 批量生成中文介绍
    if (isCancelled) return handleCancellation(jobId);
    await publishTrendingProgress(jobId, 'GENERATING_INTRO', '正在生成中文介绍...');
    const enrichedRepos = await generateRepoIntrosBatch(repos);
    const enrichedDevs = await generateDeveloperIntrosBatch(developers);

    // Step 5: 保存到数据库（先数据库后 Redis）
    if (isCancelled) return handleCancellation(jobId);
    await publishTrendingProgress(jobId, 'SAVING', '正在保存数据...');
    await saveTrendingData(jobId, enrichedRepos, enrichedDevs);

    // Step 6: 完成
    await updateTrendingJobStatus(jobId, 'COMPLETED', enrichedRepos.length, enrichedDevs.length);
    await publishTrendingProgress(
      jobId,
      'COMPLETED',
      `成功获取 ${enrichedRepos.length} 个仓库和 ${enrichedDevs.length} 位开发者`
    );

    return {
      success: true,
      repoCount: enrichedRepos.length,
      devCount: enrichedDevs.length,
    };
  } catch (error) {
    await updateTrendingJobStatus(jobId, 'FAILED', 0, 0, String(error));
    await publishTrendingProgress(jobId, 'FAILED', `任务失败: ${error}`);
    throw error;
  }
}

async function handleCancellation(jobId: string): Promise<TrendingFetchResult> {
  await updateTrendingJobStatus(jobId, 'FAILED', 0, 0, 'User cancelled');
  await publishTrendingProgress(jobId, 'CANCELLED', '任务已取消');
  return { success: false, reason: 'cancelled' };
}
```

### 5.2 并发任务防护（事务 + 锁）

```typescript
// src/workers/node/activities/trending.ts

export async function startTrendingFetchJob(
  params: TrendingFetchParams
): Promise<{ jobId: string; alreadyRunning: boolean }> {
  return await db.$transaction(async (tx) => {
    // 检查是否有正在运行的任务
    const existingJob = await tx.trendingFetchJob.findFirst({
      where: { status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
    });

    if (existingJob) {
      const jobAge = Date.now() - existingJob.startedAt.getTime();
      const isStale = jobAge > 15 * 60 * 1000; // 15分钟超时

      if (!isStale) {
        return { jobId: existingJob.id, alreadyRunning: true };
      }

      // 标记过期任务为失败
      await tx.trendingFetchJob.update({
        where: { id: existingJob.id },
        data: {
          status: 'FAILED',
          errorMessage: 'Job timed out (stale)',
          completedAt: new Date(),
        },
      });
    }

    // 创建新任务
    const newJob = await tx.trendingFetchJob.create({
      data: {
        status: 'IN_PROGRESS',
        dateRange: params.dateRange,
        triggeredBy: params.userId,
      },
    });

    return { jobId: newJob.id, alreadyRunning: false };
  });
}
```

### 5.3 LLM 批量处理（避免超时）

```typescript
// 批量处理 LLM 请求，每批 5 个
export async function generateRepoIntrosBatch(
  repos: TrendingRepoData[]
): Promise<TrendingRepoData[]> {
  const BATCH_SIZE = 5;
  const results: TrendingRepoData[] = [];

  for (let i = 0; i < repos.length; i += BATCH_SIZE) {
    const batch = repos.slice(i, i + BATCH_SIZE);

    // 并行处理当前批次
    const batchResults = await Promise.all(
      batch.map(async (repo) => {
        try {
          const descriptionCn = await generateRepoIntro(repo);
          return {
            ...repo,
            descriptionCn,
            descriptionCnSource: 'llm' as const,
          };
        } catch (error) {
          console.warn(`LLM failed for ${repo.repoFullName}:`, error);
          return {
            ...repo,
            descriptionCn: repo.description, // 降级到原始描述
            descriptionCnSource: 'fallback' as const,
          };
        }
      })
    );

    results.push(...batchResults);

    // 批次间延迟，避免 API 限流
    if (i + BATCH_SIZE < repos.length) {
      await sleep(1000);
    }
  }

  return results;
}
```

### 5.4 进度事件发布（修正顺序）

```typescript
// 先写数据库，后发 Redis（确保一致性）
export async function publishTrendingProgress(
  jobId: string,
  type: TrendingProgressEventType,
  message: string,
  detail?: Record<string, unknown>
): Promise<void> {
  const event = {
    id: generateEventId(),
    jobId,
    type,
    message,
    detail,
    createdAt: new Date(),
  };

  // Step 1: 先持久化到数据库
  await db.trendingProgressEvent.create({ data: event });

  // Step 2: 再发布到 Redis（失败不影响一致性）
  try {
    await redisPublish(`trending:progress:${jobId}`, JSON.stringify(event));
  } catch (error) {
    console.warn('Redis publish failed, clients will use polling:', error);
  }
}
```

### 5.5 Worker Activities

**文件**: `src/workers/node/activities/trending.ts`

| Activity | 功能 | 超时配置 |
|----------|------|----------|
| `startTrendingFetchJob` | 创建任务记录，事务 + 锁防并发 | 30s |
| `fetchTrendingRepos` | 抓取 GitHub Trending 仓库（混合策略） | 60s |
| `fetchTrendingDevelopers` | 抓取 GitHub Trending 开发者 | 60s |
| `generateRepoIntrosBatch` | LLM 批量生成仓库中文介绍 | 10m |
| `generateDeveloperIntrosBatch` | LLM 批量生成开发者中文介绍 | 10m |
| `saveTrendingData` | 批量保存到数据库 | 60s |
| `updateTrendingJobStatus` | 更新任务状态 | 30s |
| `publishTrendingProgress` | 发布进度事件 | 10s |

### 5.6 tRPC Router

**文件**: `src/server/api/routers/trending.ts`

```typescript
export const trendingRouter = createTRPCRouter({
  // 查询
  listRepos: protectedProcedure.input(listSchema).query(...),
  listDevelopers: protectedProcedure.input(listSchema).query(...),
  getLatestJob: protectedProcedure.query(...),
  getSettings: protectedProcedure.query(...),
  stats: protectedProcedure.query(...),

  // 操作
  triggerFetch: protectedProcedure.input(triggerSchema).mutation(...),
  cancelJob: protectedProcedure.mutation(async ({ ctx }) => {
    // 发送 Temporal 取消信号
    const handle = ctx.temporal.getHandle(workflowId);
    await handle.signal(cancelTrendingSignal);
  }),
  updateSettings: protectedProcedure.input(settingsSchema).mutation(...),

  // 订阅
  subscribeProgress: protectedProcedure.input(subscribeSchema).subscription(...),
  getProgressHistory: protectedProcedure.input(z.object({ jobId: z.string() })).query(...),
});
```

## 6. 前端实现

### 6.1 组件结构

**目录**: `src/components/trending/`

| 组件 | 功能 |
|------|------|
| `PageHeader.tsx` | 页面头部，包含 FetchButton、时间范围选择器 |
| `FetchButton.tsx` | 手动触发抓取按钮 |
| `ProgressPanel.tsx` | 实时进度展示（复用 arXiv 模式） |
| `RepoList.tsx` | 仓库列表，支持分页和语言过滤 |
| `RepoCard.tsx` | 仓库卡片（渐变排名、语言颜色、贡献者头像） |
| `DeveloperList.tsx` | 开发者列表 |
| `DeveloperCard.tsx` | 开发者卡片（头像、热门仓库、Sponsor 徽章） |
| `DateRangeSelector.tsx` | Daily/Weekly/Monthly 选择器 |
| `LanguageFilter.tsx` | 编程语言过滤器 |
| `index.ts` | 导出 |

### 6.2 RepoCard 组件

```tsx
// src/components/trending/RepoCard.tsx

'use client';

import { ArrowUpRight, GitFork, Star, TrendingUp } from 'lucide-react';
import { Badge } from '~/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar';

interface RepoCardProps {
  rank: number;
  repoFullName: string;
  repoUrl: string;
  description: string | null;
  descriptionCn: string | null;
  language: string | null;
  languageColor: string | null;
  stars: number;
  forks: number;
  starsToday: number;
  builtBy: { username: string; avatar: string }[];
}

export function RepoCard({
  rank,
  repoFullName,
  repoUrl,
  description,
  descriptionCn,
  language,
  languageColor,
  stars,
  forks,
  starsToday,
  builtBy,
}: RepoCardProps) {
  const [owner, repo] = repoFullName.split('/');
  const displayDesc = descriptionCn ?? description;

  return (
    <article className="group relative flex cursor-pointer gap-4 rounded-lg border border-border/40 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900">
      {/* 渐变排名徽章 */}
      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-sm font-bold text-white shadow-sm">
        #{rank}
      </div>

      {/* 内容区 */}
      <div className="min-w-0 flex-1 space-y-2.5">
        {/* 仓库名称 */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold leading-snug text-foreground group-hover:text-primary">
            <span className="text-muted-foreground">{owner}/</span>
            <span>{repo}</span>
          </h3>
          <a
            href={repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 rounded-md p-1.5 text-muted-foreground opacity-0 transition-all hover:bg-secondary hover:text-foreground group-hover:opacity-100"
            title="在 GitHub 中查看"
          >
            <ArrowUpRight className="size-4" />
          </a>
        </div>

        {/* 描述（优先中文） */}
        {displayDesc && (
          <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
            {displayDesc}
          </p>
        )}

        {/* 语言 + 统计信息 */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {/* 编程语言（带颜色圆点） */}
          {language && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="size-3 rounded-full"
                style={{ backgroundColor: languageColor ?? '#8b8b8b' }}
              />
              <span className="text-muted-foreground">{language}</span>
            </span>
          )}

          {/* Stars */}
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <Star className="size-3.5 fill-amber-400 text-amber-400" />
            <span className="font-medium text-foreground">
              {formatNumber(stars)}
            </span>
          </span>

          {/* Forks */}
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <GitFork className="size-3.5" />
            {formatNumber(forks)}
          </span>

          {/* 今日新增（绿色徽章） */}
          <Badge
            variant="secondary"
            className="gap-1 bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-400"
          >
            <TrendingUp className="size-3" />
            +{formatNumber(starsToday)} today
          </Badge>
        </div>

        {/* 贡献者头像叠加 */}
        {builtBy.length > 0 && (
          <div className="flex items-center gap-2 pt-1">
            <span className="text-xs text-muted-foreground">Built by</span>
            <div className="flex -space-x-2">
              {builtBy.slice(0, 5).map((contributor) => (
                <Avatar
                  key={contributor.username}
                  className="size-6 border-2 border-white dark:border-slate-900"
                >
                  <AvatarImage src={contributor.avatar} alt={contributor.username} />
                  <AvatarFallback className="text-[10px]">
                    {contributor.username[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              ))}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

function formatNumber(num: number): string {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return num.toString();
}
```

### 6.3 DeveloperCard 组件

```tsx
// src/components/trending/DeveloperCard.tsx

'use client';

import { ArrowUpRight, GitBranch, Heart } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar';
import { Badge } from '~/components/ui/badge';

interface DeveloperCardProps {
  rank: number;
  username: string;
  name: string | null;
  profileUrl: string;
  avatarUrl: string;
  introCn: string | null;
  popularRepo: {
    name: string;
    description: string | null;
    url: string;
  } | null;
  sponsorable: boolean;
}

export function DeveloperCard({
  rank,
  username,
  name,
  profileUrl,
  avatarUrl,
  introCn,
  popularRepo,
  sponsorable,
}: DeveloperCardProps) {
  return (
    <article className="group relative flex cursor-pointer gap-4 rounded-lg border border-border/40 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900">
      {/* 紫色渐变排名徽章 */}
      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-400 to-purple-500 text-sm font-bold text-white shadow-sm">
        #{rank}
      </div>

      {/* 头像 */}
      <Avatar className="size-14 shrink-0 border-2 border-border/40 shadow-sm">
        <AvatarImage src={avatarUrl} alt={username} />
        <AvatarFallback className="text-lg">
          {username[0].toUpperCase()}
        </AvatarFallback>
      </Avatar>

      {/* 内容区 */}
      <div className="min-w-0 flex-1 space-y-2">
        {/* 名称行 */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold leading-snug text-foreground group-hover:text-primary">
              {name ?? username}
            </h3>
            <p className="text-sm text-muted-foreground">@{username}</p>
          </div>
          <div className="flex items-center gap-1">
            {/* Sponsor 徽章 */}
            {sponsorable && (
              <Badge variant="outline" className="gap-1 border-pink-200 text-pink-600">
                <Heart className="size-3 fill-pink-500" />
                Sponsor
              </Badge>
            )}
            <a
              href={profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="shrink-0 rounded-md p-1.5 text-muted-foreground opacity-0 transition-all hover:bg-secondary hover:text-foreground group-hover:opacity-100"
              title="查看 GitHub 主页"
            >
              <ArrowUpRight className="size-4" />
            </a>
          </div>
        </div>

        {/* 中文介绍 */}
        {introCn && (
          <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
            {introCn}
          </p>
        )}

        {/* 热门仓库卡片 */}
        {popularRepo && (
          <div className="rounded-md bg-muted/50 p-2.5">
            <div className="flex items-center gap-2">
              <GitBranch className="size-4 text-muted-foreground" />
              <a
                href={popularRepo.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-sm font-medium hover:text-primary hover:underline"
              >
                {popularRepo.name}
              </a>
            </div>
            {popularRepo.description && (
              <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                {popularRepo.description}
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
```

### 6.4 页面路由

**目录**: `src/app/trending/`

| 路由 | 功能 |
|------|------|
| `/trending` | Trending 列表页（Tabs: 仓库/开发者） |

### 6.5 UI 设计预览

```
┌──────────────────────────────────────────────────────────────────┐
│  GitHub Trending                              [🔄 立即获取]       │
├──────────────────────────────────────────────────────────────────┤
│  [Daily ✓] [Weekly] [Monthly]         语言: [All Languages ▼]    │
├──────────────────────────────────────────────────────────────────┤
│  [📁 热门仓库]  [👥 热门开发者]                                    │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ 🥇    facebook/react                                    ↗️  ││
│  │ #1    A declarative, efficient, and flexible JavaScript     ││
│  │       library for building user interfaces.                 ││
│  │                                                             ││
│  │       用于构建用户界面的声明式、高效且灵活的 JavaScript 库    ││
│  │                                                             ││
│  │       ● JavaScript   ⭐ 220.5k   🔀 45.2k   [+152 today]   ││
│  │       Built by  👤👤👤👤👤                                  ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ 🥈    vercel/next.js                                    ↗️  ││
│  │ #2    The React Framework for the Web                       ││
│  │                                                             ││
│  │       面向 Web 的 React 框架，支持服务端渲染和静态生成        ││
│  │                                                             ││
│  │       ● TypeScript   ⭐ 120.3k   🔀 25.8k   [+98 today]    ││
│  │       Built by  👤👤👤👤👤                                  ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

### 6.6 UI 设计亮点

| 特性 | 说明 |
|------|------|
| **渐变排名徽章** | 金色(仓库)/紫色(开发者) 渐变，突出排名 |
| **语言颜色圆点** | 使用 GitHub 官方语言颜色 |
| **今日增长徽章** | 绿色背景突出增长趋势 |
| **贡献者头像叠加** | 展示活跃贡献者，增加社区感 |
| **双语描述** | 优先显示中文，保留原文 |
| **热门仓库卡片** | 开发者卡片内嵌展示代表作 |
| **Sponsor 徽章** | 可赞助开发者特殊标识 |
| **悬停动画** | 微小上移 + 阴影增强 |

## 7. LLM 集成

### 7.1 生成仓库中文介绍

```
你是一位开源项目专家，请为以下 GitHub 仓库生成简洁的中文介绍：

仓库名: {repoFullName}
描述: {description}
语言: {language}
Stars: {stars}

请用 1-2 句话介绍这个项目的主要功能和特点，适合中文开发者阅读。
直接输出介绍文字，不需要其他格式。
```

### 7.2 生成开发者中文介绍

```
你是一位技术社区专家，请为以下 GitHub 开发者生成简洁的中文介绍：

用户名: {username}
名称: {name}
热门仓库: {popularRepo}
仓库描述: {popularRepoDesc}

请用 1-2 句话介绍这位开发者，适合中文开发者了解。
直接输出介绍文字，不需要其他格式。
```

### 7.3 LLM 降级策略

| 场景 | 处理方式 | descriptionCnSource |
|------|----------|---------------------|
| LLM 成功 | 使用 LLM 生成内容 | `'llm'` |
| LLM 超时/限流 | 使用原始英文描述 | `'fallback'` |
| LLM 解析错误 | 使用原始英文描述 | `'fallback'` |
| 无原始描述 | 设为 null | `null` |

## 8. 配置项

| 配置项 | 默认值 | 说明 |
|--------|--------|------|
| 时间范围 | Daily | Daily/Weekly/Monthly 可切换 |
| 语言过滤 | 空（所有语言） | 可配置 |
| 获取数量 | Repos 25, Developers 25 | 每次获取 |
| 导航入口 | Trending | 主导航栏 |
| 自动获取时间 | UTC 02:00 | 北京时间 10:00 |
| 任务超时阈值 | 15 分钟 | 超时标记为失败 |

## 9. 文件清单

| 文件 | 操作 |
|------|------|
| `prisma/schema.prisma` | 新增 Trending 相关模型 |
| `src/server/api/routers/trending.ts` | 新建 |
| `src/server/api/schemas/trending.ts` | 新建 |
| `src/server/api/root.ts` | 注册 trendingRouter |
| `src/temporal/workflows.ts` | 新增 trendingFetchWorkflow |
| `src/temporal/interfaces/trending.ts` | 新建类型定义 |
| `src/workers/node/activities/trending.ts` | 新建 |
| `src/workers/node/activities/index.ts` | 导出 trending activities |
| `src/components/trending/PageHeader.tsx` | 新建 |
| `src/components/trending/FetchButton.tsx` | 新建 |
| `src/components/trending/ProgressPanel.tsx` | 新建 |
| `src/components/trending/RepoCard.tsx` | 新建 |
| `src/components/trending/RepoList.tsx` | 新建 |
| `src/components/trending/DeveloperCard.tsx` | 新建 |
| `src/components/trending/DeveloperList.tsx` | 新建 |
| `src/components/trending/DateRangeSelector.tsx` | 新建 |
| `src/components/trending/LanguageFilter.tsx` | 新建 |
| `src/components/trending/index.ts` | 新建 |
| `src/components/layout/MainLayout.tsx` | 添加「Trending」导航入口 |
| `src/app/trending/page.tsx` | 新建 |
| `src/app/trending/layout.tsx` | 新建 |
| `e2e/trending.spec.ts` | 新建 E2E 测试 |

## 10. 实施顺序

1. **创建分支**: `git checkout -b 007-github-trending`
2. **数据层**: Prisma schema + 迁移
3. **后端 Activities**: Trending 抓取 + LLM 批量处理
4. **Temporal Workflow**: 工作流定义（含取消支持）
5. **tRPC Router**: API 接口
6. **前端组件**: UI 实现（RepoCard, DeveloperCard 等）
7. **页面路由**: Next.js 页面
8. **导航更新**: 添加 Trending 入口
9. **测试验证**: 手动测试 + E2E

## 11. 风险与应对

| 风险 | 严重程度 | 应对措施 |
|------|----------|----------|
| 并发任务竞态条件 | 高 | 使用数据库事务 + 行级锁 |
| 未实现取消功能 | 高 | 实现 Temporal Signal 处理 |
| LLM 顺序处理超时 | 高 | 批量处理（5条/批）+ 配置长超时 |
| GitHub 封禁 IP | 中 | 混合策略 + 指数退避 + Retry-After |
| 数据去重失败 | 中 | 使用 `fetchJobId` 作为唯一约束 |
| 进度事件丢失 | 中 | 先数据库后 Redis |
| HTML 结构变更 | 中 | 监控抓取失败率，及时更新选择器 |
| LLM 服务不可用 | 中 | 降级处理 + 记录来源 |
| 数据量过大 | 低 | 定期清理（保留 30 天） |
| 时区处理错误 | 低 | 统一使用 UTC |

## 12. 监控与告警

| 监控项 | 阈值 | 告警方式 |
|--------|------|----------|
| 抓取成功率 | < 90% | 日志 + 通知 |
| 单次抓取耗时 | > 5 分钟 | 日志警告 |
| LLM 降级比例 | > 30% | 日志 + 通知 |
| 任务超时次数 | > 3 次/天 | 日志 + 通知 |
| 数据库存储量 | > 10 万条 | 触发清理任务 |
k