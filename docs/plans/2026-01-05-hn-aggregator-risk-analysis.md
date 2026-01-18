# Hacker News 热点新闻聚合器 - 风险分析与解决方案

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 识别 005-hackernews-aggregator 功能规格和实现计划中的潜在 BUG 和风险，并提供解决方案

**Architecture:** 基于 spec.md、plan.md、research.md、data-model.md 的全面审查

**Tech Stack:** TypeScript, Next.js, tRPC, Prisma, Temporal, cheerio, OpenAI SDK

---

## 风险分类汇总

| 风险级别 | 数量 | 说明 |
|---------|------|------|
| 🔴 高风险 | 4 | 可能导致系统故障或数据丢失 |
| 🟡 中风险 | 5 | 可能导致功能异常或性能问题 |
| 🟢 低风险 | 3 | 边缘情况或体验问题 |

---

## 🔴 高风险问题

### Risk 1: 并发控制存在竞态条件

**Files:**
- Issue: `specs/005-hackernews-aggregator/research.md:283-304`

**问题描述:**

当前的并发控制通过检查 `IN_PROGRESS` 状态实现，但存在 TOCTOU（Time-of-Check to Time-of-Use）竞态条件：

```typescript
// 问题代码
const runningJob = await db.hNFetchJob.findFirst({
  where: { status: 'IN_PROGRESS' }
});

if (runningJob) {
  return { jobId: runningJob.id, alreadyRunning: true };
}

// ⚠️ 两个请求可能同时通过检查，然后都创建新任务
const job = await db.hNFetchJob.create({...});
```

**影响:** 多个用户同时点击"立即获取"可能导致重复抓取，浪费 LLM 调用成本

**解决方案:**

**Step 1: 使用数据库事务和锁**

```typescript
// hackerNews.ts Activity - 修复版
export async function startFetchJob(triggeredBy?: string): Promise<{ jobId: string; alreadyRunning: boolean }> {
  return await db.$transaction(async (tx) => {
    // 使用 FOR UPDATE 锁定行
    const runningJob = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM hn_fetch_jobs
      WHERE status = 'IN_PROGRESS'
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    `;

    if (runningJob.length > 0) {
      return { jobId: runningJob[0].id, alreadyRunning: true };
    }

    // 创建新任务
    const job = await tx.hNFetchJob.create({
      data: {
        status: 'IN_PROGRESS',
        startedAt: new Date(),
        triggeredBy
      }
    });

    return { jobId: job.id, alreadyRunning: false };
  }, {
    isolationLevel: 'Serializable'
  });
}
```

**Step 2: 添加单元测试验证并发安全**

```typescript
// tests/integration/hackerNews.test.ts
describe('startFetchJob concurrency', () => {
  it('should only allow one job to start when called concurrently', async () => {
    // 并发调用 10 次
    const results = await Promise.all(
      Array(10).fill(null).map(() => startFetchJob('user-1'))
    );

    const newJobs = results.filter(r => !r.alreadyRunning);
    expect(newJobs).toHaveLength(1); // 只有一个成功创建

    // 验证数据库只有一个 IN_PROGRESS 任务
    const inProgressCount = await db.hNFetchJob.count({
      where: { status: 'IN_PROGRESS' }
    });
    expect(inProgressCount).toBe(1);
  });
});
```

---

### Risk 2: LLM JSON 解析失败未正确处理

**Files:**
- Issue: `specs/005-hackernews-aggregator/research.md:203`

**问题描述:**

LLM 返回的排序结果直接使用 `JSON.parse()`，但 LLM 可能返回非标准 JSON 格式：

```typescript
// 问题代码
const rankedIds = JSON.parse(response.choices[0]?.message?.content ?? '[]');
// ⚠️ 如果 LLM 返回 "Here is the list: [1,2,3]" 将抛出异常
```

**影响:** 整个 Workflow 失败，用户看不到任何新闻

**解决方案:**

**Step 1: 添加健壮的 JSON 提取和解析**

```typescript
// hackerNews.ts Activity
function extractJsonArray(text: string): number[] {
  // 尝试多种提取策略
  const strategies = [
    // 策略1: 直接解析
    () => JSON.parse(text),
    // 策略2: 提取第一个 JSON 数组
    () => {
      const match = text.match(/\[[\d,\s]+\]/);
      return match ? JSON.parse(match[0]) : null;
    },
    // 策略3: 提取所有数字
    () => {
      const numbers = text.match(/\d+/g);
      return numbers ? numbers.map(Number) : null;
    }
  ];

  for (const strategy of strategies) {
    try {
      const result = strategy();
      if (Array.isArray(result) && result.every(n => typeof n === 'number')) {
        return result;
      }
    } catch {
      continue;
    }
  }

  return []; // 全部失败返回空数组
}

export async function rankStoriesByRelevance(
  stories: StoryForRanking[]
): Promise<StoryForRanking[]> {
  try {
    const response = await client.chat.completions.create({...});
    const rankedIds = extractJsonArray(response.choices[0]?.message?.content ?? '');

    if (rankedIds.length === 0) {
      console.warn('LLM ranking failed, falling back to HN score');
      return stories.sort((a, b) => b.hnScore - a.hnScore).slice(0, 50);
    }

    const idToStory = new Map(stories.map(s => [s.id, s]));
    const ranked = rankedIds
      .map((id: number) => idToStory.get(id))
      .filter(Boolean);

    // 如果 LLM 返回的 ID 不完整，补充剩余的
    const rankedSet = new Set(rankedIds);
    const remaining = stories.filter(s => !rankedSet.has(s.id));

    return [...ranked, ...remaining].slice(0, 50);
  } catch (error) {
    console.error('LLM ranking error:', error);
    return stories.sort((a, b) => b.hnScore - a.hnScore).slice(0, 50);
  }
}
```

**Step 2: 添加测试覆盖边缘情况**

```typescript
// tests/unit/extractJsonArray.test.ts
describe('extractJsonArray', () => {
  it('handles valid JSON array', () => {
    expect(extractJsonArray('[1,2,3]')).toEqual([1, 2, 3]);
  });

  it('handles JSON with prefix text', () => {
    expect(extractJsonArray('Here is the result: [1, 2, 3]')).toEqual([1, 2, 3]);
  });

  it('handles malformed response with numbers', () => {
    expect(extractJsonArray('IDs: 1, 2, 3')).toEqual([1, 2, 3]);
  });

  it('returns empty array for garbage', () => {
    expect(extractJsonArray('I cannot do that')).toEqual([]);
  });
});
```

---

### Risk 3: 僵尸任务 - IN_PROGRESS 状态永不结束

**Files:**
- Issue: `specs/005-hackernews-aggregator/data-model.md:70-86`

**问题描述:**

如果 Temporal Worker 崩溃或 Workflow 超时，`HNFetchJob` 状态可能永远停留在 `IN_PROGRESS`，导致：
1. 用户永远看到"任务进行中"
2. 无法触发新的抓取任务

**影响:** 系统锁死，功能完全不可用

**解决方案:**

**Step 1: 添加任务超时自动清理**

```typescript
// hackerNews.ts Activity
const JOB_TIMEOUT_MS = 15 * 60 * 1000; // 15 分钟

export async function cleanupStaleJobs(): Promise<number> {
  const staleThreshold = new Date(Date.now() - JOB_TIMEOUT_MS);

  const result = await db.hNFetchJob.updateMany({
    where: {
      status: 'IN_PROGRESS',
      startedAt: { lt: staleThreshold }
    },
    data: {
      status: 'FAILED',
      completedAt: new Date(),
      errorMessage: 'Job timed out after 15 minutes'
    }
  });

  return result.count;
}
```

**Step 2: 在 Temporal Schedule 中添加清理任务**

```typescript
// temporal/schedules.ts
await scheduleClient.create({
  scheduleId: 'hn-cleanup-stale-jobs',
  spec: {
    intervals: [{ every: '5m' }] // 每 5 分钟检查
  },
  action: {
    type: 'startWorkflow',
    workflowType: 'cleanupStaleJobsWorkflow',
    taskQueue: 'node-queue'
  }
});
```

**Step 3: 在 startFetchJob 中增加自动清理**

```typescript
export async function startFetchJob(triggeredBy?: string) {
  // 先清理僵尸任务
  await cleanupStaleJobs();

  // 然后检查是否有运行中的任务
  return await db.$transaction(async (tx) => {
    // ... 原有逻辑
  });
}
```

---

### Risk 4: 原文抓取可能触发 SSRF 攻击

**Files:**
- Issue: `specs/005-hackernews-aggregator/research.md:62-92`

**问题描述:**

`fetchArticleContent` 直接访问任意 URL，可能被恶意 HN 帖子利用进行 SSRF 攻击：

```typescript
// 问题代码
export async function fetchArticleContent(url: string): Promise<string | null> {
  const response = await fetch(url, {...}); // ⚠️ 无 URL 验证
}
```

**影响:** 攻击者可以：
1. 扫描内网服务
2. 访问云元数据服务（如 169.254.169.254）
3. 访问本地文件（file://）

**解决方案:**

**Step 1: 添加 URL 安全验证**

```typescript
// hackerNews.ts Activity
import { URL } from 'url';

const BLOCKED_HOSTS = [
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '169.254.169.254', // AWS 元数据
  'metadata.google.internal', // GCP 元数据
];

const BLOCKED_PROTOCOLS = ['file:', 'ftp:', 'data:'];

function isUrlSafe(urlString: string): boolean {
  try {
    const url = new URL(urlString);

    // 检查协议
    if (BLOCKED_PROTOCOLS.includes(url.protocol)) {
      return false;
    }

    // 只允许 http/https
    if (!['http:', 'https:'].includes(url.protocol)) {
      return false;
    }

    // 检查主机
    const hostname = url.hostname.toLowerCase();
    if (BLOCKED_HOSTS.includes(hostname)) {
      return false;
    }

    // 检查私有 IP 范围
    if (isPrivateIP(hostname)) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

function isPrivateIP(hostname: string): boolean {
  const privateRanges = [
    /^10\./,
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
    /^192\.168\./,
    /^fc00:/i,
    /^fe80:/i,
  ];
  return privateRanges.some(range => range.test(hostname));
}

export async function fetchArticleContent(url: string): Promise<string | null> {
  if (!isUrlSafe(url)) {
    console.warn(`Blocked unsafe URL: ${url}`);
    return null;
  }

  // ... 原有抓取逻辑
}
```

**Step 2: 添加安全测试**

```typescript
// tests/unit/urlSafety.test.ts
describe('isUrlSafe', () => {
  it('blocks localhost', () => {
    expect(isUrlSafe('http://localhost/admin')).toBe(false);
    expect(isUrlSafe('http://127.0.0.1:8080')).toBe(false);
  });

  it('blocks private IPs', () => {
    expect(isUrlSafe('http://192.168.1.1/')).toBe(false);
    expect(isUrlSafe('http://10.0.0.1/')).toBe(false);
  });

  it('blocks cloud metadata', () => {
    expect(isUrlSafe('http://169.254.169.254/latest/meta-data/')).toBe(false);
  });

  it('blocks file protocol', () => {
    expect(isUrlSafe('file:///etc/passwd')).toBe(false);
  });

  it('allows valid public URLs', () => {
    expect(isUrlSafe('https://example.com/article')).toBe(true);
    expect(isUrlSafe('https://github.com/repo')).toBe(true);
  });
});
```

---

## 🟡 中风险问题

### Risk 5: LLM 调用无成本控制

**Files:**
- Issue: `specs/005-hackernews-aggregator/research.md:126-150`

**问题描述:**

每次抓取调用 LLM 生成 100 条摘要 + 1 次排序，无成本上限控制。

**影响:** 恶意用户频繁手动触发可能产生高额 API 费用

**解决方案:**

```typescript
// hackerNews.ts Activity
const DAILY_LLM_CALL_LIMIT = 500;

async function checkLLMQuota(): Promise<boolean> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const count = await db.hNFetchJob.count({
    where: {
      startedAt: { gte: today },
      status: { in: ['COMPLETED', 'IN_PROGRESS'] }
    }
  });

  // 每次抓取约 101 次调用（100 摘要 + 1 排序）
  const estimatedCalls = count * 101;
  return estimatedCalls < DAILY_LLM_CALL_LIMIT;
}

export async function startFetchJob(triggeredBy?: string) {
  if (!await checkLLMQuota()) {
    throw new Error('Daily LLM quota exceeded. Try again tomorrow.');
  }
  // ... 原有逻辑
}
```

---

### Risk 6: 搜索无防注入措施

**Files:**
- Issue: `specs/005-hackernews-aggregator/contracts/hackerNews.router.ts`

**问题描述:**

关键词搜索直接拼接到 SQL 全文搜索，可能存在 SQL 注入风险。

**解决方案:**

```typescript
// hackerNews.ts tRPC Router
import { z } from 'zod';

const searchInputSchema = z.object({
  keyword: z.string()
    .max(100)
    .regex(/^[a-zA-Z0-9\u4e00-\u9fa5\s\-_.]+$/, 'Invalid characters in search')
    .optional(),
  // ...
});

// 使用 Prisma 的参数化查询而非原生 SQL
const results = await db.hackerNewsItem.findMany({
  where: {
    OR: [
      { title: { contains: keyword, mode: 'insensitive' } },
      { summary: { contains: keyword, mode: 'insensitive' } }
    ]
  }
});
```

---

### Risk 7: 无 HNGlobalSettings 初始化策略

**Files:**
- Issue: `specs/005-hackernews-aggregator/data-model.md:50-59`

**问题描述:**

`HNGlobalSettings` 表可能为空，导致读取配置时出错。

**解决方案:**

```typescript
// hackerNews.ts Activity
async function getOrCreateSettings(): Promise<HNGlobalSettings> {
  let settings = await db.hNGlobalSettings.findFirst();

  if (!settings) {
    settings = await db.hNGlobalSettings.create({
      data: {
        fetchFrequency: 'DAILY'
      }
    });
  }

  return settings;
}
```

---

### Risk 8: 无分页上限，可能 OOM

**Files:**
- Issue: `specs/005-hackernews-aggregator/contracts/hackerNews.router.ts`

**问题描述:**

虽然 pageSize 限制为 50，但没有限制总页数。恶意请求可能请求极大页码。

**解决方案:**

```typescript
const listNewsInputSchema = z.object({
  page: z.number().int().min(1).max(100), // 限制最大 100 页
  pageSize: z.number().int().min(10).max(50).default(20),
});

// 在查询中使用 skip 上限
const MAX_SKIP = 5000;
const skip = Math.min((page - 1) * pageSize, MAX_SKIP);
```

---

### Risk 9: 内容抓取无大小限制

**Files:**
- Issue: `specs/005-hackernews-aggregator/research.md:86`

**问题描述:**

`$('body').text().slice(0, 5000)` 在内存中处理整个页面，恶意网站可能返回超大响应。

**解决方案:**

```typescript
export async function fetchArticleContent(url: string): Promise<string | null> {
  const MAX_RESPONSE_SIZE = 5 * 1024 * 1024; // 5MB

  const response = await fetch(url, {
    signal: controller.signal,
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; GitHubSentinel/1.0)'
    }
  });

  // 检查 Content-Length
  const contentLength = response.headers.get('content-length');
  if (contentLength && parseInt(contentLength) > MAX_RESPONSE_SIZE) {
    console.warn(`Response too large: ${contentLength} bytes`);
    return null;
  }

  // 流式读取并限制大小
  const reader = response.body?.getReader();
  if (!reader) return null;

  let chunks: Uint8Array[] = [];
  let totalSize = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    totalSize += value.length;
    if (totalSize > MAX_RESPONSE_SIZE) {
      reader.cancel();
      console.warn('Response exceeded size limit');
      return null;
    }

    chunks.push(value);
  }

  const html = Buffer.concat(chunks).toString('utf-8');
  // ... 继续解析
}
```

---

## 🟢 低风险问题

### Risk 10: 无优雅降级的空状态处理

**问题描述:** 首次使用时，新闻列表为空，用户体验不佳。

**解决方案:**

```tsx
// components/hacker-news/NewsList.tsx
function NewsList() {
  const { data, isLoading } = trpc.hackerNews.list.useQuery({});

  if (isLoading) return <Skeleton />;

  if (!data?.items.length) {
    return (
      <EmptyState
        icon={<NewspaperIcon />}
        title="暂无热点新闻"
        description="点击「立即获取」按钮抓取最新 Hacker News 热点"
        action={<FetchButton />}
      />
    );
  }

  return <NewsGrid items={data.items} />;
}
```

---

### Risk 11: hotRank 范围验证不一致

**Files:**
- Issue: `specs/005-hackernews-aggregator/data-model.md:148`

**问题描述:**

文档说 `hotRank: 1-50 范围内`，但 Prisma schema 中 `@default(0)`，可能导致验证不一致。

**解决方案:**

```prisma
// schema.prisma
hotRank Int @default(1) // 默认值应在有效范围内
```

```typescript
// 存储时验证
function normalizeHotRank(rank: number, maxRank: number = 50): number {
  return Math.max(1, Math.min(rank, maxRank));
}
```

---

### Risk 12: 定时任务配置不持久化到 Temporal

**问题描述:**

用户在 UI 修改抓取频率后，需要同步更新 Temporal Schedule，否则定时任务仍按旧频率运行。

**解决方案:**

```typescript
// hackerNews.ts tRPC Router
async function updateFetchFrequency(frequency: HNFetchFrequency) {
  // 1. 更新数据库
  await db.hNGlobalSettings.update({
    where: { id: settingsId },
    data: { fetchFrequency: frequency }
  });

  // 2. 更新 Temporal Schedule
  const scheduleClient = new ScheduleClient(temporalClient.connection);
  const handle = scheduleClient.getHandle('hn-fetch-schedule');

  const cronExpr = frequencyToCron(frequency);
  await handle.update((schedule) => ({
    ...schedule,
    spec: { cronExpressions: [cronExpr] }
  }));
}

function frequencyToCron(freq: HNFetchFrequency): string {
  switch (freq) {
    case 'DAILY': return '0 2 * * *';
    case 'EVERY_4H': return '0 */4 * * *';
    case 'EVERY_8H': return '0 */8 * * *';
  }
}
```

---

## 实施优先级建议

| 顺序 | 风险 | 建议 |
|------|------|------|
| 1 | Risk 1: 竞态条件 | 立即修复，使用数据库事务 |
| 2 | Risk 4: SSRF | 立即修复，上线前必须完成 |
| 3 | Risk 3: 僵尸任务 | 高优先级，添加清理机制 |
| 4 | Risk 2: JSON 解析 | 高优先级，添加容错处理 |
| 5 | Risk 5-9 | 中优先级，逐步完善 |
| 6 | Risk 10-12 | 低优先级，可后续迭代 |

---

Plan complete and saved to `docs/plans/2026-01-05-hn-aggregator-risk-analysis.md`. Two execution options:

**1. Subagent-Driven (this session)** - I dispatch fresh subagent per task, review between tasks, fast iteration

**2. Parallel Session (separate)** - Open new session with executing-plans, batch execution with checkpoints

**Which approach?**
