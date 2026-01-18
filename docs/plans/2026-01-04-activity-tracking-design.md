# GitHub 动态追踪与简报生成系统设计

> **版本**: v2.0 (2026-01-04 修订)
> **修订说明**: 根据技术审查报告修复 P0/P1 问题，详见 `2026-01-04-activity-tracking-review.md`

## 概述

实现及时获取关注的 GitHub 项目最新动态（包括最新功能、bug 修复和热门 Issue），汇总生成 Markdown 简报，支持按时间段搜索和动态拼接。

## 功能需求

1. **动态获取**：定时任务（日更/周更）+ 手动指定时间段获取
2. **数据存储**：原始动态入库，标注时间范围，支持增量补充
3. **首页改造**：登录后展示动态列表页，未登录显示营销页
4. **时间筛选**：三种模式可切换
   - 日历范围选择器
   - 预设时间段（今天、本周、本月等）
   - 时间线浏览
5. **动态展示**：按仓库分组 → 仓库内按时间混合展示 + 类型筛选
6. **报告生成**：按需点击生成 AI 简报，AI 判断热门 Issue
7. **数据清理**：定期清理过期数据

## 数据流（修订）

```
用户选择时间段
    ↓
[Query] 查询数据库已有数据 + 返回覆盖情况
    ↓
前端判断是否有缺失数据
    ↓
[Mutation] 用户确认后触发获取缺失数据
    ↓
[Query + Polling] 轮询 Workflow 状态
    ↓
数据入库完成后刷新列表
    ↓
按仓库分组展示原始动态
    ↓
用户点击"生成简报" → [Mutation] 调用 AI 分析 → 存储报告
```

**关键变更**：Query 不再触发副作用，改为显式 Mutation 触发数据获取。

## 技术选型

| 层级 | 技术 |
|------|------|
| UI 组件 | shadcn/ui（Calendar、Tabs、Select、Card、ScrollArea） |
| 时间筛选 | 日历范围选择器 + 预设快捷项 + 时间线浏览 |
| 状态管理 | React Query (tRPC) |
| 后端 | tRPC Router + Temporal Workflow |
| AI 处理 | Node Worker（不使用 Python Worker） |
| 数据库 | Prisma + PostgreSQL |
| 安全 | DOMPurify (XSS)、AES-256-GCM (Token 加密)、Rate Limiting |

---

## 数据模型变更（修订）

### 新增 ActivityItem 表

```prisma
enum ActivityType {
  COMMIT
  ISSUE
  PULL_REQUEST
}

enum ActivityState {
  OPEN
  CLOSED
  MERGED
}

model ActivityItem {
  id             String        @id @default(cuid())
  subscriptionId String
  type           ActivityType
  externalId     String        // 格式: "{type}:{github_id}"，用于去重
  title          String        @db.VarChar(500)
  url            String        @db.VarChar(2048)
  author         String        @db.VarChar(100)
  authorAvatar   String?       @db.VarChar(2048)

  // 提取的高频查询字段（避免 JSON 查询）
  state          ActivityState?
  commentCount   Int           @default(0)

  // 时间字段（全部 UTC，使用 timestamptz）
  createdAt      DateTime      @db.Timestamptz  // GitHub 上的创建时间
  updatedAt      DateTime      @db.Timestamptz  // GitHub 上的更新时间
  fetchedAt      DateTime      @default(now()) @db.Timestamptz

  // 软删除支持
  deletedAt      DateTime?     @db.Timestamptz

  // 扩展数据（低频访问）
  metadata       Json?

  // 关系
  subscription   Subscription  @relation(fields: [subscriptionId], references: [id], onDelete: Cascade)

  // 索引
  @@unique([subscriptionId, type, externalId])
  @@index([subscriptionId, type, state, createdAt(sort: Desc)])
  @@index([subscriptionId, createdAt(sort: Desc)])
  @@index([author, createdAt(sort: Desc)])
  @@index([fetchedAt])
  @@index([deletedAt, fetchedAt])

  @@map("activity_items")
}
```

### 新增 ActivityCoverage 表（记录已检查的时间段）

```prisma
model ActivityCoverage {
  id             String   @id @default(cuid())
  subscriptionId String
  date           DateTime @db.Date          // 按天记录覆盖情况
  itemCount      Int      @default(0)       // 该天的动态数量
  checkedAt      DateTime @default(now())   // 检查时间

  subscription   Subscription @relation(fields: [subscriptionId], references: [id], onDelete: Cascade)

  @@unique([subscriptionId, date])
  @@index([subscriptionId, date])
  @@map("activity_coverage")
}
```

### 修改 RepositoryUpdate 表（移除冗余 JSON）

```prisma
model RepositoryUpdate {
  id               String   @id @default(cuid())
  subscriptionId   String
  fetchedAt        DateTime @default(now())
  periodStart      DateTime
  periodEnd        DateTime
  // 移除冗余字段，通过时间范围关联 ActivityItem 查询
  // commitsJson      Json     -- 已移除
  // issuesJson       Json     -- 已移除
  // pullRequestsJson Json     -- 已移除
  hasChanges       Boolean  @default(false)
  summary          String?  @db.Text         // AI 生成的摘要（可选）
  createdAt        DateTime @default(now())

  subscription Subscription @relation(fields: [subscriptionId], references: [id], onDelete: Cascade)
  reports      Report[]

  @@index([subscriptionId])
  @@index([subscriptionId, periodStart, periodEnd])
  @@index([fetchedAt])
  @@map("repository_updates")
}
```

### 修改 Subscription 表

```prisma
model Subscription {
  // ... 现有字段 ...

  activityItems    ActivityItem[]
  activityCoverage ActivityCoverage[]
}
```

---

## 安全设计（新增）

### 1. 授权检查

所有 API 必须验证用户只能访问自己的数据：

```typescript
// 所有查询必须包含 userId 过滤
const activities = await ctx.db.activityItem.findMany({
  where: {
    subscription: { userId: ctx.session.user.id }, // 强制过滤
    subscriptionId: { in: input.subscriptionIds },
  },
});
```

### 2. XSS 防护

来自 GitHub 的数据入库前必须清理：

```typescript
import DOMPurify from "isomorphic-dompurify";

function sanitizeGitHubData(raw: GitHubActivityRaw): SanitizedActivity {
  return {
    title: DOMPurify.sanitize(raw.title, { ALLOWED_TAGS: [] }),
    author: DOMPurify.sanitize(raw.author, { ALLOWED_TAGS: [] }),
    url: validateGitHubUrl(raw.url), // 只允许 github.com 域名
  };
}
```

### 3. GitHub Token 加密存储

OAuth Token 使用 AES-256-GCM 加密后存储：

```typescript
// 加密存储
const encryptedToken = await encryptToken(accessToken);
await db.account.update({
  where: { id: accountId },
  data: { access_token: encryptedToken },
});

// 使用时解密
const decryptedToken = await decryptToken(account.access_token);
const octokit = new Octokit({ auth: decryptedToken });
```

### 4. 输入验证

```typescript
const DATE_RANGE_CONFIG = {
  maxDaysRange: 90,      // 单次查询最大天数
  maxHistoryDays: 365,   // 最远可查询历史
  maxFutureDays: 0,      // 禁止查询未来
  maxSubscriptions: 50,  // 单次最多查询订阅数
};

const dateRangeSchema = z.object({
  startDate: z.date(),
  endDate: z.date(),
}).refine(
  (data) => data.startDate <= data.endDate,
  { message: "Start date must be before end date" }
).refine(
  (data) => diffDays(data.startDate, data.endDate) <= DATE_RANGE_CONFIG.maxDaysRange,
  { message: "Date range cannot exceed 90 days" }
);
```

### 5. Rate Limiting

```typescript
const rateLimiters = {
  query: new Ratelimit({ limiter: slidingWindow(100, "1m") }),      // 100次/分钟
  mutation: new Ratelimit({ limiter: slidingWindow(30, "1m") }),    // 30次/分钟
  generateReport: new Ratelimit({ limiter: slidingWindow(10, "1h") }), // 10次/小时
};
```

---

## 定期清理任务（修订）

### 清理策略

| 数据类型 | 保留策略 | 清理时机 |
|---------|---------|---------|
| ActivityItem | 保留最近 90 天 | 每日凌晨 04:00 |
| ActivityCoverage | 保留最近 90 天 | 每日凌晨 04:00 |
| RepositoryUpdate | 保留最近 180 天 | 每日凌晨 04:00 |
| Report (已软删除) | 软删除 7 天后硬删除 | 现有任务已实现 |

### Temporal Workflow（分批删除）

```typescript
export async function cleanupActivityDataWorkflow(input: {
  batchSize: number;
}): Promise<CleanupResult> {
  let totalDeleted = { activityItems: 0, repositoryUpdates: 0 };
  let hasMore = true;

  while (hasMore) {
    const batchResult = await nodeActivities.cleanupActivityBatch({
      retentionDays: 90,
      batchSize: input.batchSize,
    });

    totalDeleted.activityItems += batchResult.activityItemsDeleted;
    hasMore = batchResult.hasMore;

    if (hasMore) {
      await sleep('5s'); // 批次间隔，避免锁表
    }
  }

  // 清理 RepositoryUpdate（同样分批）
  await cleanupRepositoryUpdates({ retentionDays: 180, batchSize: input.batchSize });

  return totalDeleted;
}
```

### Schedule 配置

```typescript
{
  scheduleId: 'cleanup-activity-data',
  spec: {
    cronExpressions: ['0 4 * * *'],  // 每日 04:00
  },
  action: {
    type: 'startWorkflow',
    workflowType: 'cleanupActivityDataWorkflow',
    args: [{ batchSize: 1000 }],
    taskQueue: TASK_QUEUES.NODE,
  },
}
```

---

## API 设计（修订）

### 新增 activityRouter

```typescript
// src/server/api/routers/activity.ts

export const activityRouter = createTRPCRouter({
  /**
   * [Query] 按时间段查询已有动态 + 返回覆盖情况
   * 纯查询，不触发副作用
   */
  getByDateRange: protectedProcedure
    .input(z.object({
      subscriptionIds: z.array(z.string().cuid()).max(50).optional(),
      startDate: z.date(),
      endDate: z.date(),
      types: z.array(z.nativeEnum(ActivityType)).optional(),
      cursor: z.string().optional(),
      limit: z.number().min(1).max(100).default(50),
    }).refine(/* 日期范围验证 */))
    .query(async ({ ctx, input }) => {
      // 1. 授权检查：强制过滤当前用户
      const activities = await ctx.db.activityItem.findMany({
        where: {
          subscription: { userId: ctx.session.user.id },
          ...(input.subscriptionIds?.length && {
            subscriptionId: { in: input.subscriptionIds },
          }),
          createdAt: { gte: input.startDate, lte: input.endDate },
          deletedAt: null,
        },
        take: input.limit + 1,
        cursor: input.cursor ? { id: input.cursor } : undefined,
        orderBy: { createdAt: 'desc' },
      });

      // 2. 计算覆盖情况
      const coverage = await calculateCoverage(
        ctx.db,
        ctx.session.user.id,
        input.subscriptionIds,
        input.startDate,
        input.endDate
      );

      return {
        items: activities.slice(0, input.limit),
        nextCursor: activities.length > input.limit ? activities[input.limit].id : undefined,
        coverage, // { covered: string[], missing: string[], pending: string[] }
      };
    }),

  /**
   * [Query] 按仓库分组获取动态
   */
  getGroupedByRepo: protectedProcedure
    .input(z.object({
      startDate: z.date(),
      endDate: z.date(),
      types: z.array(z.nativeEnum(ActivityType)).optional(),
      limit: z.number().min(1).max(20).default(10), // 每页仓库数
      cursor: z.string().optional(),
    }))
    .query(async ({ ctx, input }) => {
      // 返回按仓库分组的动态，每个仓库默认显示最近 N 条
      // ...
    }),

  /**
   * [Query] 获取时间线数据（分页）
   */
  getTimeline: protectedProcedure
    .input(z.object({
      types: z.array(z.nativeEnum(ActivityType)).optional(),
      cursor: z.string().optional(),
      limit: z.number().min(1).max(100).default(50),
    }))
    .query(async ({ ctx, input }) => {
      // 返回按时间排序的动态列表
      // ...
    }),

  /**
   * [Mutation] 触发获取缺失时间段的数据
   * 显式副作用，启动 Temporal Workflow
   */
  fetchMissingData: protectedProcedure
    .input(z.object({
      subscriptionIds: z.array(z.string().cuid()).min(1).max(10),
      dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(90),
    }))
    .mutation(async ({ ctx, input }) => {
      await checkRateLimit(ctx.session.user.id, 'mutation');

      // 验证订阅所有权
      const validSubs = await ctx.db.subscription.findMany({
        where: {
          id: { in: input.subscriptionIds },
          userId: ctx.session.user.id,
        },
      });

      if (validSubs.length !== input.subscriptionIds.length) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }

      // 启动 Workflow（按天粒度，自动去重）
      const workflowIds: string[] = [];
      for (const sub of validSubs) {
        for (const date of input.dates) {
          const workflowId = `fetch-activity:${sub.id}:${date}`;
          try {
            await temporalClient.workflow.start('fetchActivityByDateWorkflow', {
              workflowId,
              workflowIdReusePolicy: 'REJECT_DUPLICATE',
              taskQueue: 'node-queue',
              args: [{
                subscriptionId: sub.id,
                repoOwner: sub.repoOwner,
                repoName: sub.repoName,
                date,
              }],
            });
            workflowIds.push(workflowId);
          } catch (e) {
            if (e instanceof WorkflowExecutionAlreadyStartedError) {
              workflowIds.push(workflowId); // 已存在，也返回 ID
            } else {
              throw e;
            }
          }
        }
      }

      return { workflowIds, status: 'triggered' };
    }),

  /**
   * [Query] 查询 Workflow 执行状态
   */
  getFetchStatus: protectedProcedure
    .input(z.object({
      workflowIds: z.array(z.string()).max(100),
    }))
    .query(async ({ ctx, input }) => {
      const statuses = await Promise.all(
        input.workflowIds.map(async (id) => {
          try {
            const handle = temporalClient.workflow.getHandle(id);
            const desc = await handle.describe();
            return {
              workflowId: id,
              status: desc.status.name, // RUNNING, COMPLETED, FAILED
            };
          } catch {
            return { workflowId: id, status: 'NOT_FOUND' };
          }
        })
      );
      return statuses;
    }),

  /**
   * [Mutation] 为指定时间段生成 AI 简报
   */
  generateReport: protectedProcedure
    .input(z.object({
      subscriptionId: z.string().cuid(),
      startDate: z.date(),
      endDate: z.date(),
    }))
    .mutation(async ({ ctx, input }) => {
      await checkRateLimit(ctx.session.user.id, 'generateReport');

      // 验证订阅所有权
      const subscription = await ctx.db.subscription.findFirst({
        where: {
          id: input.subscriptionId,
          userId: ctx.session.user.id,
        },
      });

      if (!subscription) {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }

      // 启动报告生成 Workflow
      const workflowId = `report:${input.subscriptionId}:${input.startDate.toISOString()}:${input.endDate.toISOString()}`;

      const handle = await temporalClient.workflow.start('generateReportWorkflow', {
        workflowId,
        workflowIdReusePolicy: 'REJECT_DUPLICATE',
        taskQueue: 'node-queue',
        args: [{
          subscriptionId: input.subscriptionId,
          userId: ctx.session.user.id,
          repoOwner: subscription.repoOwner,
          repoName: subscription.repoName,
          startDate: input.startDate.toISOString(),
          endDate: input.endDate.toISOString(),
        }],
      });

      return { workflowId: handle.workflowId, status: 'started' };
    }),
});
```

### 修改 reportRouter

```typescript
reportRouter = {
  // ... 现有方法 ...

  /**
   * 按时间段查询已生成的报告
   */
  getByDateRange: protectedProcedure
    .input(z.object({
      subscriptionId: z.string().cuid().optional(),
      startDate: z.date(),
      endDate: z.date(),
    }))
    .query(async ({ ctx, input }) => {
      const reports = await ctx.db.report.findMany({
        where: {
          userId: ctx.session.user.id, // 授权检查
          createdAt: { gte: input.startDate, lte: input.endDate },
          deletedAt: null,
          ...(input.subscriptionId && {
            repositoryUpdate: { subscriptionId: input.subscriptionId },
          }),
        },
        orderBy: { createdAt: 'desc' },
      });
      return reports;
    }),
}
```

---

## Temporal Workflow 变更（修订）

### Workflow ID 设计规范

| Workflow 类型 | ID 格式 | 去重策略 |
|--------------|---------|---------|
| 按天获取动态 | `fetch-activity:{subscriptionId}:{YYYY-MM-DD}` | REJECT_DUPLICATE |
| 生成报告 | `report:{subscriptionId}:{startDate}:{endDate}` | REJECT_DUPLICATE |
| 定时清理 | `cleanup:{YYYY-MM-DD}` | ALLOW_DUPLICATE |

### 新增 Workflow

```typescript
/**
 * 按天获取动态（按天粒度便于去重和缓存）
 */
export async function fetchActivityByDateWorkflow(input: {
  subscriptionId: string;
  repoOwner: string;
  repoName: string;
  date: string; // YYYY-MM-DD
}): Promise<{
  success: boolean;
  itemsCount: number;
  error?: string;
}> {
  try {
    // 1. 检查是否已有该天数据
    const existing = await nodeActivities.checkCoverage({
      subscriptionId: input.subscriptionId,
      date: input.date,
    });

    if (existing.isCovered) {
      return { success: true, itemsCount: existing.itemCount };
    }

    // 2. 从 GitHub 获取数据
    const activities = await nodeActivities.fetchGitHubActivityByDate({
      owner: input.repoOwner,
      repo: input.repoName,
      date: input.date,
    });

    // 3. 清理并保存数据（带 XSS 防护）
    const saved = await nodeActivities.saveActivityItems({
      subscriptionId: input.subscriptionId,
      date: input.date,
      items: activities,
    });

    return { success: true, itemsCount: saved.savedCount };
  } catch (error) {
    return {
      success: false,
      itemsCount: 0,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * 生成 AI 报告
 */
export async function generateReportWorkflow(input: {
  subscriptionId: string;
  userId: string;
  repoOwner: string;
  repoName: string;
  startDate: string;
  endDate: string;
}): Promise<{
  success: boolean;
  reportId?: string;
  error?: string;
}> {
  try {
    // 1. 获取时间段内的所有动态
    const activities = await nodeActivities.getActivitiesForReport({
      subscriptionId: input.subscriptionId,
      startDate: input.startDate,
      endDate: input.endDate,
    });

    if (activities.length === 0) {
      return { success: true, reportId: undefined };
    }

    // 2. 调用 AI 生成报告
    const report = await nodeActivities.generateAIReport({
      owner: input.repoOwner,
      repo: input.repoName,
      activities,
      periodStart: input.startDate,
      periodEnd: input.endDate,
    });

    // 3. 保存报告
    const saved = await nodeActivities.saveReport({
      userId: input.userId,
      subscriptionId: input.subscriptionId,
      title: report.title,
      content: report.content,
      summary: report.summary,
      periodStart: input.startDate,
      periodEnd: input.endDate,
    });

    return { success: true, reportId: saved.reportId };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
```

### Node Activities 配置（修订）

```typescript
// 根据仓库规模动态配置超时
const getActivityOptions = (repoSize: 'small' | 'medium' | 'large') => ({
  small: { startToCloseTimeout: '2m', heartbeatTimeout: '30s' },
  medium: { startToCloseTimeout: '10m', heartbeatTimeout: '1m' },
  large: { startToCloseTimeout: '30m', heartbeatTimeout: '2m' },
}[repoSize]);

const nodeActivities = proxyActivities<NodeActivities>({
  taskQueue: 'node-queue',
  startToCloseTimeout: '10m', // 默认值
  heartbeatTimeout: '1m',
  retry: {
    maximumAttempts: 5,
    initialInterval: '5s',
    backoffCoefficient: 2,
    maximumInterval: '5m',
    nonRetryableErrorTypes: [
      'RATE_LIMITED',      // GitHub 限流单独处理
      'PERMISSION_DENIED',
      'NOT_FOUND',
    ],
  },
});
```

### Rate Limit 感知重试

```typescript
// Activity 实现中
export async function fetchGitHubActivityByDate(input: FetchInput) {
  try {
    return await octokit.repos.listCommits({ ... });
  } catch (error) {
    if (error.status === 429) {
      const resetTime = error.response.headers['x-ratelimit-reset'];
      const waitSeconds = Math.max(0, Number(resetTime) - Date.now() / 1000);

      throw new ApplicationError(
        `Rate limited. Reset in ${waitSeconds}s`,
        { type: 'RATE_LIMITED', retryAfter: waitSeconds }
      );
    }
    throw error;
  }
}

// Workflow 中处理 Rate Limit
export async function fetchActivityByDateWorkflow(input: FetchInput) {
  const MAX_RATE_LIMIT_RETRIES = 3;

  for (let attempt = 0; attempt < MAX_RATE_LIMIT_RETRIES; attempt++) {
    try {
      return await nodeActivities.fetchGitHubActivityByDate(input);
    } catch (error) {
      if (error.cause?.type === 'RATE_LIMITED') {
        const waitTime = Math.min(error.cause.retryAfter || 3600, 3600);
        await workflow.sleep(`${waitTime}s`);
        continue;
      }
      throw error;
    }
  }

  throw new Error('Exceeded rate limit retry attempts');
}
```

---

## 前端页面设计

### 首页改造

登录后展示动态列表页，未登录显示原有营销页。

```
┌─────────────────────────────────────────────────────────────┐
│  GitHub Sentinel                            [用户头像] ▼    │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  筛选模式: [日历范围] [预设时间] [时间线]            │   │
│  ├─────────────────────────────────────────────────────┤   │
│  │  日历范围: 2025-01-01 ~ 2025-01-15    [查询]        │   │
│  │  快捷: [今天] [本周] [本月] [最近7天] [最近30天]     │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ ⚠️ 部分数据缺失 (3天)           [获取缺失数据]      │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  类型筛选: [全部] [Commits] [Issues] [PRs]                 │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ 📦 facebook/react                    [生成AI简报]   │   │
│  ├─────────────────────────────────────────────────────┤   │
│  │ 🔀 PR #28234 - Add new concurrent features          │   │
│  │    @acdlite · 2小时前 · 💬 12 · 👍 45               │   │
│  │ ─────────────────────────────────────────────────── │   │
│  │ 🐛 Issue #28230 - Memory leak in useEffect          │   │
│  │    @user123 · 5小时前 · 💬 8 · 🔥 热门              │   │
│  │ ─────────────────────────────────────────────────── │   │
│  │ 📝 Commit a1b2c3d - fix: resolve hydration mismatch │   │
│  │    @gaearon · 1天前                                 │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ 📦 vercel/next.js                    [生成AI简报]   │   │
│  ├─────────────────────────────────────────────────────┤   │
│  │ ...                                                 │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 前端数据流（修订）

```typescript
// 1. 查询已有数据 + 覆盖情况
const { data, refetch } = trpc.activity.getByDateRange.useQuery({
  startDate,
  endDate,
  types: selectedTypes,
});

// 2. 显示缺失数据提示
const hasMissingData = data?.coverage.missing.length > 0;

// 3. 用户点击按钮触发获取
const fetchMutation = trpc.activity.fetchMissingData.useMutation({
  onSuccess: (result) => setWorkflowIds(result.workflowIds),
});

// 4. 轮询 Workflow 状态
const { data: statuses } = trpc.activity.getFetchStatus.useQuery(
  { workflowIds },
  {
    enabled: workflowIds.length > 0,
    refetchInterval: 2000,
  }
);

// 5. 所有 Workflow 完成后刷新数据
useEffect(() => {
  if (statuses?.every(s => s.status === 'COMPLETED')) {
    refetch();
    setWorkflowIds([]);
  }
}, [statuses]);
```

### 性能优化

| 问题 | 解决方案 |
|------|---------|
| 大数据量渲染 | 虚拟列表 (`@tanstack/react-virtual`) |
| 仓库过多 | 分页加载（每页 10-20 个仓库） |
| 仓库内动态过多 | 默认折叠，显示最近 5 条 |
| 加载状态 | Skeleton 占位符 |
| 多 Tab 同步 | BroadcastChannel + React Query invalidate |

### shadcn 组件使用

| 功能 | 组件 |
|------|------|
| 筛选模式切换 | `Tabs` |
| 日期范围选择 | `Calendar` + `Popover` + `DateRangePicker` |
| 预设时间选项 | `Button` 组合或 `ToggleGroup` |
| 类型筛选 | `ToggleGroup` 或 `Select` |
| 仓库卡片 | `Card` |
| 动态列表 | `ScrollArea` |
| 加载更多 | `Button` + Infinite Scroll |
| 生成简报按钮 | `Button` |
| 加载状态 | `Skeleton` |
| 缺失数据提示 | `Alert` |
| 进度指示 | `Progress` |

---

## 文件结构

### 新增/修改文件

```
prisma/
└── schema.prisma                    # 更新数据模型

src/
├── app/
│   └── page.tsx                     # 改造首页
│
├── components/
│   └── activity/
│       ├── ActivityDashboard.tsx    # 主容器
│       ├── DateRangeFilter.tsx      # 日历范围选择器
│       ├── PresetDateFilter.tsx     # 预设时间快捷选项
│       ├── TimelineView.tsx         # 时间线浏览模式
│       ├── FilterModeTabs.tsx       # 筛选模式切换
│       ├── ActivityTypeFilter.tsx   # 类型筛选器
│       ├── RepoActivityCard.tsx     # 仓库动态卡片
│       ├── ActivityItem.tsx         # 单条动态展示
│       ├── GenerateReportButton.tsx # 生成AI简报按钮
│       ├── MissingDataAlert.tsx     # 缺失数据提示（新增）
│       └── FetchProgress.tsx        # 获取进度指示（新增）
│
├── lib/
│   ├── crypto.ts                    # Token 加密/解密（新增）
│   ├── sanitize.ts                  # XSS 清理（新增）
│   └── rate-limit.ts                # Rate Limiting（新增）
│
├── server/api/
│   ├── routers/
│   │   ├── activity.ts              # 新增：动态查询 Router
│   │   ├── index.ts                 # 修改：注册 activityRouter
│   │   └── report.ts                # 修改：新增时间段查询
│   └── middleware/
│       ├── auth-check.ts            # 授权检查中间件（新增）
│       └── rate-limit.ts            # Rate Limit 中间件（新增）
│
├── temporal/
│   ├── workflows.ts                 # 新增 Workflow
│   ├── schedules.ts                 # 新增清理任务 Schedule
│   └── interfaces.ts                # 新增类型定义
│
└── workers/node/
    └── activities/
        ├── github.ts                # 修改：新增按天获取方法
        ├── activity.ts              # 新增：ActivityItem 存取
        ├── ai-report.ts             # 新增：AI 简报生成
        ├── cleanup.ts               # 新增：数据清理
        └── sanitize.ts              # 新增：数据清理（XSS）
```

---

## 实现优先级（修订）

| 阶段 | 任务 | 依赖 | 预计工时 |
|------|------|------|---------|
| 1 | Prisma schema 更新 + 迁移 | - | 0.5 天 |
| 2 | 安全基础设施（加密、清理、限流） | 阶段 1 | 1 天 |
| 3 | Node Activities 实现（含安全修复） | 阶段 2 | 2 天 |
| 4 | Temporal Workflow 实现（含并发控制） | 阶段 3 | 1.5 天 |
| 5 | tRPC Router 实现（含授权检查） | 阶段 4 | 1.5 天 |
| 6 | 前端组件开发 | 阶段 5 | 2-3 天 |
| 7 | 首页改造集成 | 阶段 6 | 1 天 |
| 8 | 清理任务 Schedule 配置 | 阶段 4 | 0.5 天 |
| 9 | 测试与修复 | 阶段 7 | 1-2 天 |
| **总计** | | | **11-13 天** |

---

## 设计决策记录

| 决策点 | 选择 | 理由 |
|--------|------|------|
| 触发方式 | 定时 + 手动时间段 | 平衡及时性与 API 成本 |
| Webhook | 暂不实现 | 降低初期复杂度 |
| 时间筛选 | 三种模式可切换 | 满足不同使用场景 |
| 缺失数据处理 | 显式触发获取（Mutation） | 避免 Query 副作用 |
| 报告生成 | 按需点击生成 | 节省 AI 调用成本 |
| 动态展示 | 按仓库分组 + 时间混合 | 信息组织清晰 |
| 热门 Issue | AI 判断 | 综合分析更准确 |
| 首页定位 | 登录后改为动态列表 | 核心功能直达 |
| AI 实现 | Node Worker | 统一技术栈，暂不动 Python |
| 数据存储 | ActivityItem 单一数据源 | 避免数据冗余 |
| 数据清理 | 分批删除 + 软删除 | 避免锁表 |
| 并发控制 | Workflow ID 去重 | Temporal 原生支持 |
| 安全防护 | XSS + Token 加密 + Rate Limit | 多层防御 |

---

## 相关文档

- 技术审查报告：`docs/plans/2026-01-04-activity-tracking-review.md`
