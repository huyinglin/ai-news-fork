# GitHub 动态追踪系统设计审查报告

**审查日期**: 2026-01-04
**审查对象**: `docs/plans/2026-01-04-activity-tracking-design.md`

---

## 审查摘要

| 审查领域 | 发现问题数 | 严重 | 中等 | 低 |
|---------|-----------|------|------|-----|
| 数据模型设计 | 8 | 2 | 4 | 2 |
| API 设计与并发 | 6 | 2 | 3 | 1 |
| Temporal Workflow | 7 | 1 | 4 | 2 |
| GitHub API 限流 | 5 | 2 | 2 | 1 |
| 前端性能与 UX | 6 | 1 | 3 | 2 |
| 安全性 | 6 | 3 | 2 | 1 |
| **总计** | **38** | **11** | **18** | **9** |

---

## P0 严重问题（必须修复）

### 1. 授权检查缺失 (IDOR 漏洞)

**问题描述**：`getByDateRange` 接口接受 `subscriptionIds` 参数但未验证所有权，攻击者可访问其他用户的数据。

**影响**：用户数据泄露

**修复方案**：
```typescript
getByDateRange: protectedProcedure
  .input(z.object({
    subscriptionIds: z.array(z.string().cuid()).optional(),
    startDate: z.date(),
    endDate: z.date(),
  }))
  .query(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;

    // 强制过滤当前用户的订阅
    const activities = await ctx.db.activityItem.findMany({
      where: {
        subscription: { userId }, // 关键：双重过滤
        ...(input.subscriptionIds?.length && {
          subscriptionId: { in: input.subscriptionIds },
        }),
      },
    });

    return activities;
  }),
```

---

### 2. Query 触发副作用（架构问题）

**问题描述**：`getByDateRange` 是 Query 但会触发 Temporal Workflow（副作用），违反 tRPC 最佳实践。

**影响**：
- React Query 缓存策略失效
- 违反 GET 请求语义
- 可能导致重复触发

**修复方案**：拆分为三个独立端点

```typescript
// Query：纯查询已有数据
getByDateRange: protectedProcedure.query()

// Mutation：显式触发数据获取
fetchMissingActivities: protectedProcedure.mutation()

// Query：查询 Workflow 状态
getFetchStatus: protectedProcedure.query()
```

**前端使用模式**：
```typescript
// 1. 查询现有数据
const { data } = trpc.activity.getByDateRange.useQuery({...});

// 2. 用户点击按钮触发获取
const fetchMutation = trpc.activity.fetchMissingActivities.useMutation();

// 3. 轮询状态
const { data: status } = trpc.activity.getFetchStatus.useQuery(
  { workflowIds },
  { refetchInterval: 2000 }
);
```

---

### 3. 并发重复请求（资源浪费）

**问题描述**：多个用户同时查询相同时间段会触发重复的 GitHub API 调用。

**影响**：
- 浪费 GitHub API 配额
- 数据库重复写入
- 可能触发限流

**修复方案**：基于 Temporal Workflow ID 去重

```typescript
// Workflow ID 格式：fetch-activity:{subscriptionId}:{date}
const workflowId = `fetch-activity:${subscriptionId}:${date}`;

await temporalClient.workflow.start(fetchActivityByDateRange, {
  workflowId,
  workflowIdReusePolicy: WorkflowIdReusePolicy.REJECT_DUPLICATE,
  args: [input],
});
```

---

### 4. XSS 存储型攻击

**问题描述**：来自 GitHub 的 `title`、`author` 等字段可能包含恶意脚本。

**影响**：攻击者可通过精心构造的 Issue 标题窃取用户 Cookie

**修复方案**：多层防御

```typescript
// 层级 1：入库时清理
import DOMPurify from "isomorphic-dompurify";

function sanitizeGitHubData(raw: unknown) {
  return {
    title: DOMPurify.sanitize(parsed.title, { ALLOWED_TAGS: [] }),
    author: DOMPurify.sanitize(parsed.author, { ALLOWED_TAGS: [] }),
  };
}

// 层级 2：前端渲染时验证 URL
function sanitizeUrl(url: string): string {
  const parsed = new URL(url);
  if (!parsed.hostname.endsWith("github.com")) return "#";
  return url;
}

// 层级 3：CSP 策略
"Content-Security-Policy": "default-src 'self'; script-src 'self'"
```

---

### 5. GitHub Token 明文存储

**问题描述**：OAuth Token 可能以明文存储在数据库中。

**影响**：数据库泄露将导致所有用户的 GitHub 账户被盗

**修复方案**：AES-256-GCM 加密存储

```typescript
const ALGORITHM = "aes-256-gcm";

export async function encryptToken(plaintext: string): Promise<string> {
  const iv = randomBytes(16);
  const key = Buffer.from(ENCRYPTION_KEY, "hex");
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}
```

---

### 6. 数据冗余设计

**问题描述**：`ActivityItem` 和 `RepositoryUpdate.commitsJson/issuesJson/pullRequestsJson` 存储重叠数据。

**影响**：
- 数据不一致风险
- 存储成本翻倍
- 查询歧义

**修复方案**：选择 `ActivityItem` 作为单一数据源

```prisma
model RepositoryUpdate {
  id             String   @id @default(cuid())
  subscriptionId String
  periodStart    DateTime
  periodEnd      DateTime
  hasChanges     Boolean  @default(false)
  summary        String?  // AI 摘要
  // 移除 JSON 字段，通过时间范围关联 ActivityItem
}
```

---

## P1 中等问题（应该修复）

### 7. 缺失关键索引

**问题**：缺少按类型过滤的复合索引

**修复**：
```prisma
@@index([subscriptionId, type, createdAt(sort: Desc)])
@@index([author, createdAt(sort: Desc)])
```

---

### 8. Activity 超时配置不足

**问题**：5 分钟超时对大型仓库不够

**修复**：根据仓库规模动态配置

| 仓库规模 | startToCloseTimeout | heartbeatTimeout |
|---------|---------------------|------------------|
| 小型 | 2m | 30s |
| 中型 | 10m | 1m |
| 大型 | 30m | 2m |

---

### 9. Rate Limit 重试策略不合理

**问题**：1s/2s/4s 重试间隔无法应对 GitHub 1 小时限流

**修复**：
```typescript
retry: {
  maximumAttempts: 5,
  initialInterval: '5s',
  backoffCoefficient: 2,
  maximumInterval: '5m',
  nonRetryableErrorTypes: ['RateLimitExceededError'],
}
```

配合 Workflow 层面的 Rate Limit 等待：
```typescript
if (error.type === 'RATE_LIMITED') {
  await workflow.sleep(`${error.retryAfter}s`);
}
```

---

### 10. 清理任务锁表风险

**问题**：大批量删除会导致长时间锁表

**修复**：分批删除 + 软删除

```typescript
async function cleanupActivityBatch(batchSize: number = 1000) {
  let hasMore = true;
  while (hasMore) {
    const deleted = await prisma.$executeRaw`
      DELETE FROM activity_items
      WHERE id IN (
        SELECT id FROM activity_items
        WHERE fetched_at < ${cutoffDate}
        LIMIT ${batchSize}
      )
    `;
    hasMore = deleted === batchSize;
    await sleep(100); // 让出 CPU
  }
}
```

---

### 11. 日期范围无限制

**问题**：可查询任意时间跨度，导致资源滥用

**修复**：
```typescript
const DATE_RANGE_CONFIG = {
  maxDaysRange: 90,      // 单次最大天数
  maxHistoryDays: 365,   // 最远历史
  maxFutureDays: 0,      // 禁止未来
};
```

---

### 12. 大数据量渲染性能

**问题**：50 仓库 × 100 条 = 5000 条数据直接渲染

**修复**：
- 虚拟列表 (`@tanstack/react-virtual`)
- 分页 API（每页 10-20 个仓库）
- 仓库内默认折叠，展开时按需加载

---

### 13. 无 Rate Limiting

**问题**：无请求频率限制，可被 DoS 攻击

**修复**：
```typescript
const rateLimiters = {
  query: new Ratelimit({ limiter: Ratelimit.slidingWindow(100, "1m") }),
  generateReport: new Ratelimit({ limiter: Ratelimit.slidingWindow(10, "1h") }),
};
```

---

### 14. GitHub API 配额估算

**问题**：未预估 API 调用量，可能快速耗尽配额

**估算**：

| 场景 | 每仓库调用数 | 安全用户规模 (5000/h) |
|------|------------|---------------------|
| 月度查询 | 6-10 次 | ~500 仓库/小时 |
| 大型仓库 | 28+ 次 | ~170 仓库/小时 |

**修复**：
- 实现 Token Bucket 限流器
- 多层缓存（Redis + PostgreSQL）
- ETag 条件请求（304 不计入配额）

---

### 15. Workflow 与现有系统数据竞争

**问题**：`fetchActivityByDateRange` 和 `githubSentinelWorkflow` 可能同时写入相同数据

**修复**：数据库唯一约束 + Upsert

```prisma
@@unique([subscriptionId, type, externalId])
```

```typescript
await prisma.activityItem.upsert({
  where: { subscriptionId_type_externalId: {...} },
  create: item,
  update: item,
});
```

---

## P2 低优先级问题

### 16. 时区处理不一致

**问题**：GitHub 返回 UTC，数据库可能使用本地时区

**修复**：统一使用 `@db.Timestamptz`，入库时确保 UTC

---

### 17. metadata JSON 无法索引

**问题**：高频查询字段（如 `state`）在 JSON 中无法索引

**修复**：提取高频字段到独立列

```prisma
model ActivityItem {
  state         String?
  commentCount  Int @default(0)
  metadata      Json? // 仅保留低频数据
}
```

---

### 18. 时间筛选模式切换状态混乱

**问题**：三种模式切换时状态可能丢失

**修复**：
- 使用 URL 状态持久化
- 切换模式时智能转换为等效时间范围

---

### 19. 移动端适配不足

**问题**：设计文档未考虑移动端

**修复**：
- 筛选器使用折叠面板
- 活动卡片简化展示
- 操作按钮收进下拉菜单

---

### 20. Markdown 注入风险

**问题**：AI 生成的报告可能包含恶意链接

**修复**：
- 只允许 `https://github.com` 链接
- 禁用图片或限制来源
- DOMPurify 清理

---

## 架构改进建议

### 整体数据流优化

```
┌─────────────────────────────────────────────────────────────────┐
│                          前端                                   │
│  getByDateRange ────── fetchMissing ────── getFetchStatus       │
│      (Query)            (Mutation)           (Query+Poll)       │
└────────┬─────────────────────┬─────────────────────┬───────────┘
         │                     │                     │
         ▼                     ▼                     ▼
┌─────────────────────────────────────────────────────────────────┐
│                       tRPC Router                               │
│  1. 授权检查 (userId 过滤)                                       │
│  2. Rate Limiting                                               │
│  3. 输入验证 (日期范围限制)                                       │
└────────┬─────────────────────┬─────────────────────┬───────────┘
         │                     │                     │
         ▼                     ▼                     ▼
┌───────────────────┐   ┌─────────────────────────────────────────┐
│    PostgreSQL     │   │              Temporal Server             │
│  ActivityItem     │◄──│  Workflow ID 去重                        │
│  (唯一约束去重)    │   │  动态超时配置                             │
│  (分批清理)       │   │  Rate Limit 感知重试                      │
└───────────────────┘   └─────────────────────────────────────────┘
                               │
                               ▼
                        ┌─────────────────┐
                        │   GitHub API    │
                        │  Token Bucket   │
                        │  ETag 缓存      │
                        └─────────────────┘
```

---

## 实施优先级

| 阶段 | 问题编号 | 预计工时 |
|------|---------|---------|
| **Week 1** | #1, #4, #5 (安全类) | 3-4 天 |
| **Week 2** | #2, #3, #6 (架构类) | 3-4 天 |
| **Week 3** | #7-#11 (性能类) | 3-4 天 |
| **Week 4** | #12-#15 (体验类) | 3-4 天 |
| **持续** | #16-#20 (优化类) | 按需 |

---

## 结论

设计方案整体架构合理，但存在 **11 个严重问题** 需要在开发前解决，特别是：

1. **安全问题**：授权检查、XSS 防护、Token 加密
2. **架构问题**：Query 副作用、并发去重、数据冗余
3. **稳定性问题**：Rate Limit 处理、超时配置

建议在正式开发前，先完成 P0 问题的设计修订，更新到原设计文档中。
