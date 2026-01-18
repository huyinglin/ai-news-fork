# Tasks: GitHub 动态追踪与简报生成系统 (v2.0)

**Input**: 设计文档 `docs/plans/2026-01-04-activity-tracking-design.md` (v2.0)
**审计报告**: `docs/plans/2026-01-04-activity-tracking-tasks-review.md`
**版本**: v2.0 - 根据 TPM 审计重构

---

## 执行策略

- **总任务数**: 28
- **预计工时**: 9 天
- **关键路径**: T01 → T06 → T07 → T08 → T13 → T16 → TQ02 → T19 → T23 → TQ03
- **质量门禁**: 每个 Milestone 结束前必须通过对应的 TQ 任务

---

## M0: Foundation (Day 1-2)

**目标**: 基础设施就绪，CI 门禁生效

### Setup & Dependencies

- [ ] **T01** [P] 安装新依赖
  - **产物**: package.json 更新
  - **命令**: `bun add isomorphic-dompurify @upstash/ratelimit @upstash/redis @tanstack/react-virtual && bun add -D @types/dompurify`
  - **DoD**: `bun install` 成功，无 peer dependency 警告
  - **验收**: `bun run typecheck` 通过
  - **估算**: S (15 min)

- [ ] **T02** 添加环境变量配置
  - **产物**: `src/env.js` 更新 + `.env.example` 同步
  - **范围**: ENCRYPTION_KEY, UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN
  - **DoD**:
    1. env.js 新增 3 个变量的 Zod schema
    2. .env.example 包含占位符
    3. ENCRYPTION_KEY 要求 64 字符 hex string (256-bit)
  - **验收**: `bun run typecheck` 通过
  - **估算**: S (30 min)
  - **依赖**: T01

### Security Infrastructure

- [ ] **T03** [P] 创建 Token 加密工具
  - **产物**: `src/lib/crypto.ts`
  - **范围**: 新建文件
  - **DoD**:
    ```typescript
    export function encryptToken(plaintext: string): string
    export function decryptToken(ciphertext: string): string
    // 使用 AES-256-GCM，IV 随机生成并附加到密文
    ```
    1. 单元测试: 加密 → 解密 = 原文
    2. 单元测试: 篡改密文 → 解密失败
    3. 密钥从环境变量读取，不硬编码
  - **验收**: `bun test src/lib/crypto.test.ts` 全绿
  - **估算**: S (1h)
  - **依赖**: T02

- [ ] **T04** [P] 创建 XSS 清理工具
  - **产物**: `src/lib/sanitize.ts`
  - **范围**: 新建文件
  - **DoD**:
    ```typescript
    export function sanitizeText(input: string): string  // 移除所有 HTML 标签
    export function sanitizeUrl(url: string): string     // 只允许 github.com 域名
    export function sanitizeGitHubActivity(raw: GitHubActivityRaw): SanitizedActivity
    ```
    1. 单元测试: `<script>alert(1)</script>` → 空字符串
    2. 单元测试: 非 github.com URL → '#'
  - **验收**: `bun test src/lib/sanitize.test.ts` 全绿
  - **估算**: S (1h)
  - **依赖**: T01

- [ ] **T05** [P] 创建 Rate Limit 配置
  - **产物**: `src/lib/rate-limit.ts`
  - **范围**: 新建文件
  - **DoD**:
    ```typescript
    export const rateLimiters = {
      query: Ratelimit({ limiter: slidingWindow(100, "1m") }),
      mutation: Ratelimit({ limiter: slidingWindow(30, "1m") }),
      generateReport: Ratelimit({ limiter: slidingWindow(10, "1h") }),
    }
    export async function checkRateLimit(userId: string, type: keyof typeof rateLimiters): Promise<void>
    ```
    1. 超限时抛出 TRPCError({ code: 'TOO_MANY_REQUESTS' })
    2. 单元测试: 连续调用 101 次 query → 第 101 次失败
  - **验收**: `bun test src/lib/rate-limit.test.ts` 全绿
  - **估算**: S (1h)
  - **依赖**: T02

### Database Schema

- [ ] **T06** 更新 Prisma Schema
  - **产物**: `prisma/schema.prisma` 变更
  - **范围**: 新增 ActivityType, ActivityState enum; 新增 ActivityItem, ActivityCoverage model; 更新 Subscription 关系
  - **DoD**:
    1. `npx prisma validate` 通过
    2. 包含设计文档中的所有索引:
       - `@@unique([subscriptionId, type, externalId])`
       - `@@index([subscriptionId, type, state, createdAt(sort: Desc)])`
       - `@@index([subscriptionId, createdAt(sort: Desc)])`
       - `@@index([author, createdAt(sort: Desc)])`
       - `@@index([fetchedAt])`
       - `@@index([deletedAt, fetchedAt])`
    3. 暂不修改 RepositoryUpdate（数据迁移在 M3）
  - **验收**: Schema 语法正确，关系完整
  - **估算**: S (1h)
  - **依赖**: T01

- [ ] **T07** 生成并应用 Prisma Migration
  - **产物**: `prisma/migrations/YYYYMMDD_activity_tracking/migration.sql`
  - **范围**: 数据库变更
  - **DoD**:
    1. `npx prisma migrate dev --name activity_tracking` 成功
    2. `npx prisma generate` 成功
    3. 本地数据库有新表 `activity_items`, `activity_coverage`
  - **验收**: `npx prisma migrate status` 显示已应用
  - **估算**: S (30 min)
  - **依赖**: T06

### Quality Gate

- [ ] **TQ01** 添加 CI 质量门禁
  - **产物**: `.github/workflows/ci.yml` (新建或更新)
  - **范围**: CI 配置
  - **DoD**:
    ```yaml
    on: [pull_request]
    jobs:
      quality:
        steps:
          - bun install
          - bun run lint        # biome check
          - bun run typecheck   # tsc --noEmit
          - bun test            # vitest
          - bun run build       # next build
    ```
    1. PR 触发自动运行
    2. 任一步骤失败则阻止 merge
  - **验收**: 提交测试 PR，CI 自动运行
  - **估算**: S (1h)
  - **依赖**: T07

**M0 Checkpoint**:
- `bun run lint && bun run typecheck && bun test && bun run build` 全部通过
- CI 在 PR 上自动运行

**并行执行组 A**: T03, T04, T05 (无相互依赖，可同时进行)

---

## M1: Backend MVP (Day 3-5)

**目标**: API 层功能完整，可被前端调用

### Type Definitions

- [ ] **T08** 添加 Temporal 类型定义
  - **产物**: `src/temporal/interfaces.ts` 更新
  - **范围**: 新增类型
  - **DoD**:
    ```typescript
    // 新增类型
    export interface FetchActivityByDateInput {
      subscriptionId: string;
      repoOwner: string;
      repoName: string;
      date: string; // YYYY-MM-DD
    }

    export interface FetchActivityByDateOutput {
      success: boolean;
      itemsCount: number;
      error?: string;
    }

    export interface GenerateReportInput {
      subscriptionId: string;
      userId: string;
      repoOwner: string;
      repoName: string;
      startDate: string;
      endDate: string;
    }

    export interface GenerateReportOutput {
      success: boolean;
      reportId?: string;
      error?: string;
    }

    export interface ActivityItemData {
      type: 'COMMIT' | 'ISSUE' | 'PULL_REQUEST';
      externalId: string;
      title: string;
      url: string;
      author: string;
      authorAvatar?: string;
      state?: 'OPEN' | 'CLOSED' | 'MERGED';
      commentCount: number;
      createdAt: Date;
      updatedAt: Date;
      metadata?: Record<string, unknown>;
    }
    ```
  - **验收**: `bun run typecheck` 通过
  - **估算**: S (30 min)
  - **依赖**: T07

### Node Activities

- [ ] **T09** [P] 实现 GitHub 按天获取 Activity
  - **产物**: `src/workers/node/activities/github.ts` 更新
  - **范围**: 新增方法
  - **DoD**:
    ```typescript
    export async function fetchGitHubActivityByDate(input: {
      owner: string;
      repo: string;
      date: string;
    }): Promise<ActivityItemData[]>
    ```
    1. 调用 GitHub API 获取指定日期的 commits, issues, PRs
    2. 处理 Rate Limit: 检测 429 → 抛出 `{ type: 'RATE_LIMITED', retryAfter: number }`
    3. 处理分页: 自动获取所有页
    4. 单元测试: mock API 返回，验证数据转换
  - **验收**: 单元测试通过
  - **估算**: M (3h)
  - **依赖**: T08

- [ ] **T10** [P] 实现 ActivityItem 存取 Activity
  - **产物**: `src/workers/node/activities/activity.ts` (新建)
  - **范围**: 新建文件
  - **DoD**:
    ```typescript
    export async function saveActivityItems(input: {
      subscriptionId: string;
      date: string;
      items: ActivityItemData[];
    }): Promise<{ savedCount: number }>

    export async function getActivitiesForReport(input: {
      subscriptionId: string;
      startDate: string;
      endDate: string;
    }): Promise<ActivityItemData[]>
    ```
    1. saveActivityItems 使用 `createMany({ skipDuplicates: true })` 或逐条 upsert
    2. 入库前调用 sanitize 清理数据
    3. 同时更新 ActivityCoverage 记录
    4. 单元测试: 重复调用不报错，数据不重复
  - **验收**: 单元测试通过
  - **估算**: M (2h)
  - **依赖**: T08, T04

- [ ] **T11** [P] 实现数据清理 Activity (XSS)
  - **产物**: `src/workers/node/activities/sanitize.ts` (新建)
  - **范围**: 新建文件
  - **DoD**:
    ```typescript
    export function sanitizeActivityItems(items: ActivityItemData[]): ActivityItemData[]
    ```
    1. 调用 `src/lib/sanitize.ts` 的方法
    2. 清理 title, author 字段
    3. 验证并清理 url 字段
    4. 单元测试: 包含 XSS payload 的数据被清理
  - **验收**: 单元测试通过
  - **估算**: S (1h)
  - **依赖**: T04, T08

- [ ] **T12** [P] 实现 Coverage 检查 Activity
  - **产物**: `src/workers/node/activities/coverage.ts` (新建)
  - **范围**: 新建文件
  - **DoD**:
    ```typescript
    export async function checkCoverage(input: {
      subscriptionId: string;
      date: string;
    }): Promise<{ isCovered: boolean; itemCount: number }>

    export async function updateCoverage(input: {
      subscriptionId: string;
      date: string;
      itemCount: number;
    }): Promise<void>
    ```
    1. 查询 ActivityCoverage 表
    2. 单元测试: 未覆盖返回 false，已覆盖返回 true + count
  - **验收**: 单元测试通过
  - **估算**: S (1h)
  - **依赖**: T08

### Temporal Workflow

- [ ] **T13** 实现 fetchActivityByDateWorkflow
  - **产物**: `src/temporal/workflows.ts` 更新
  - **范围**: 新增 Workflow
  - **DoD**:
    ```typescript
    export async function fetchActivityByDateWorkflow(
      input: FetchActivityByDateInput
    ): Promise<FetchActivityByDateOutput>
    ```
    1. 流程: checkCoverage → (if not covered) fetchGitHub → sanitize → save
    2. Rate Limit 重试: 捕获 RATE_LIMITED 错误 → sleep(retryAfter) → 重试（最多 3 次）
    3. 配置:
       - `startToCloseTimeout`: 根据仓库规模动态 (小: 2m, 中: 10m, 大: 30m)
       - `heartbeatTimeout`: 1m
    4. Activity retry: `maximumAttempts: 5, nonRetryableErrorTypes: ['RATE_LIMITED', 'PERMISSION_DENIED', 'NOT_FOUND']`
    5. 添加 search attributes: subscriptionId, date
  - **验收**:
    1. Temporal UI 可见 Workflow
    2. Mock Rate Limit 错误，观察重试行为
  - **估算**: M (4h)
  - **依赖**: T09, T10, T11, T12

### tRPC Router

- [ ] **T14** 创建 activityRouter 框架
  - **产物**: `src/server/api/routers/activity.ts` (新建)
  - **范围**: 新建文件 + 注册到 appRouter
  - **DoD**:
    ```typescript
    export const activityRouter = createTRPCRouter({
      // 占位，后续任务实现具体方法
    });
    ```
    1. 文件创建成功
    2. 在 `src/server/api/root.ts` 注册: `activity: activityRouter`
    3. `bun run typecheck` 通过
  - **验收**: 应用启动无错误
  - **估算**: S (30 min)
  - **依赖**: T07

- [ ] **T15** 实现 getByDateRange Query
  - **产物**: `src/server/api/routers/activity.ts` 更新
  - **范围**: 新增 Query
  - **DoD**:
    ```typescript
    getByDateRange: protectedProcedure
      .input(z.object({
        subscriptionIds: z.array(z.string().cuid()).max(50).optional(),
        startDate: z.date(),
        endDate: z.date(),
        types: z.array(z.nativeEnum(ActivityType)).optional(),
        cursor: z.string().optional(),
        limit: z.number().min(1).max(100).default(50),
      }))
      .query(...)
    ```
    1. 强制 userId 过滤: `subscription: { userId: ctx.session.user.id }`
    2. 软删除过滤: `deletedAt: null`
    3. Cursor-based 分页
    4. 返回 coverage 信息: `{ items, nextCursor, coverage: { covered, missing, pending } }`
    5. 集成测试: 授权过滤正确
  - **验收**: 集成测试通过
  - **估算**: M (2h)
  - **依赖**: T14, T10

- [ ] **T16** 实现 fetchMissingData Mutation
  - **产物**: `src/server/api/routers/activity.ts` 更新
  - **范围**: 新增 Mutation
  - **DoD**:
    ```typescript
    fetchMissingData: protectedProcedure
      .input(z.object({
        subscriptionIds: z.array(z.string().cuid()).min(1).max(10),
        dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(90),
      }))
      .mutation(...)
    ```
    1. Rate Limit 检查: `await checkRateLimit(userId, 'mutation')`
    2. 所有权校验: 验证所有 subscriptionIds 属于当前用户
    3. Workflow 启动:
       - ID 格式: `fetch-activity:{subscriptionId}:{date}`
       - 去重策略: `workflowIdReusePolicy: 'REJECT_DUPLICATE'`
    4. 处理 WorkflowExecutionAlreadyStartedError: 不报错，返回已存在的 ID
    5. 集成测试: 所有权校验 + Workflow 启动
  - **验收**: 集成测试通过
  - **估算**: M (2h)
  - **依赖**: T13, T14, T05

- [ ] **T17** 实现 getFetchStatus Query
  - **产物**: `src/server/api/routers/activity.ts` 更新
  - **范围**: 新增 Query
  - **DoD**:
    ```typescript
    getFetchStatus: protectedProcedure
      .input(z.object({
        workflowIds: z.array(z.string()).max(100),
      }))
      .query(...)
    ```
    1. 批量查询 Workflow 状态
    2. 返回: `Array<{ workflowId, status: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'NOT_FOUND' }>`
    3. 捕获异常: Workflow 不存在返回 NOT_FOUND
  - **验收**: 单元测试通过
  - **估算**: S (1h)
  - **依赖**: T14, T13

### Quality Gate

- [ ] **TQ02** 编写核心功能集成测试
  - **产物**:
    - `tests/integration/activity-router.test.ts`
    - `tests/integration/fetch-workflow.test.ts`
  - **范围**: 新建测试文件
  - **DoD**:
    **Router 测试**:
    1. getByDateRange: 未授权用户无法访问他人数据
    2. getByDateRange: 分页正确
    3. fetchMissingData: 非所有者订阅返回 FORBIDDEN
    4. fetchMissingData: 正确启动 Workflow

    **Workflow 测试** (使用 Temporal test server):
    1. 正常流程: 获取 → 清理 → 保存
    2. Rate Limit: 触发重试
    3. Coverage hit: 跳过获取
  - **验收**: `bun test tests/integration` 全绿
  - **估算**: L (4h)
  - **依赖**: T15, T16, T17

**M1 Checkpoint**:
- 所有 Activity 单元测试通过
- 所有 Router 集成测试通过
- Workflow 在 Temporal UI 可见并可手动触发

**并行执行组 B**: T09, T10, T11, T12 (不同文件，无相互依赖)

---

## M2: Frontend + AI (Day 6-8)

**目标**: 用户可以在界面上查看动态、触发获取、生成报告

### UI Components

- [ ] **T18** [P] 创建纯 UI 组件
  - **产物**:
    - `src/components/activity/ActivityItem.tsx`
    - `src/components/activity/RepoActivityCard.tsx`
    - `src/components/activity/ActivityTypeFilter.tsx`
    - `src/components/activity/MissingDataAlert.tsx`
    - `src/components/activity/FetchProgress.tsx`
    - `src/components/activity/DateRangeFilter.tsx`
  - **范围**: 新建 6 个组件文件
  - **DoD**:
    1. 纯展示组件，通过 props 接收数据
    2. 使用 shadcn/ui 组件 (Card, Button, Alert, Progress, Calendar)
    3. 响应式布局 (移动端适配)
    4. TypeScript 类型完整
  - **验收**: 组件可在 Storybook 或独立页面预览
  - **估算**: M (4h)
  - **依赖**: TQ02 (API ready)

- [ ] **T19** 创建 ActivityDashboard 主容器
  - **产物**: `src/components/activity/ActivityDashboard.tsx`
  - **范围**: 新建文件
  - **DoD**:
    ```typescript
    export function ActivityDashboard(): JSX.Element
    ```
    1. 集成所有 T18 组件
    2. 使用 `@tanstack/react-virtual` 实现虚拟列表
    3. 状态管理:
       - 时间范围选择
       - 类型筛选
       - 缺失数据检测
       - Workflow 状态轮询
    4. 数据获取流程:
       ```typescript
       const { data } = trpc.activity.getByDateRange.useQuery(...)
       const fetchMutation = trpc.activity.fetchMissingData.useMutation(...)
       const { data: statuses } = trpc.activity.getFetchStatus.useQuery(
         { workflowIds },
         { enabled: workflowIds.length > 0, refetchInterval: 2000 }
       )
       ```
    5. 性能: 1000 条数据流畅滚动 (60fps)
  - **验收**:
    1. 手动测试各交互流程
    2. Performance tab 验证无明显卡顿
  - **估算**: M (4h)
  - **依赖**: T18

### AI Report

- [ ] **T20** [P] 实现 AI 报告生成 Activity
  - **产物**: `src/workers/node/activities/ai-report.ts` (新建)
  - **范围**: 新建文件
  - **DoD**:
    ```typescript
    export async function generateAIReport(input: {
      owner: string;
      repo: string;
      activities: ActivityItemData[];
      periodStart: string;
      periodEnd: string;
    }): Promise<{
      title: string;
      content: string;  // Markdown
      summary: string;
    }>
    ```
    1. 使用 DASHSCOPE_API_KEY 调用 qwen3-max
    2. Prompt 设计: 生成 Markdown 格式报告，包含:
       - 摘要
       - 重要功能更新
       - Bug 修复
       - 热门 Issue (AI 判断)
    3. Token 超限处理: activities > 50 条时截断
    4. 错误处理: API 失败抛出可重试异常
    5. 单元测试: mock API 返回
  - **验收**: 单元测试通过
  - **估算**: M (3h)
  - **依赖**: T08

- [ ] **T21** 实现 generateReportWorkflow
  - **产物**: `src/temporal/workflows.ts` 更新
  - **范围**: 新增 Workflow
  - **DoD**:
    ```typescript
    export async function generateReportWorkflow(
      input: GenerateReportInput
    ): Promise<GenerateReportOutput>
    ```
    1. 流程: getActivities → generateAIReport → saveReport
    2. 空数据处理: activities 为空时返回 success + undefined reportId
    3. 配置: `startToCloseTimeout: '5m'`
  - **验收**: Temporal UI 可见 Workflow
  - **估算**: S (1h)
  - **依赖**: T20, T10

- [ ] **T22** 实现 generateReport Mutation
  - **产物**: `src/server/api/routers/activity.ts` 更新
  - **范围**: 新增 Mutation
  - **DoD**:
    ```typescript
    generateReport: protectedProcedure
      .input(z.object({
        subscriptionId: z.string().cuid(),
        startDate: z.date(),
        endDate: z.date(),
      }))
      .mutation(...)
    ```
    1. Rate Limit: `await checkRateLimit(userId, 'generateReport')` (10次/小时)
    2. 所有权校验
    3. Workflow 启动 + ID 去重
  - **验收**: 集成测试通过
  - **估算**: S (1h)
  - **依赖**: T21, T14

### Homepage

- [ ] **T23** 创建首页登录/未登录分流
  - **产物**:
    - `src/components/home/LoggedInHome.tsx`
    - `src/components/home/PublicHome.tsx`
    - `src/app/page.tsx` 更新
  - **范围**: 新建 2 个组件 + 修改 1 个文件
  - **DoD**:
    1. LoggedInHome: 渲染 ActivityDashboard
    2. PublicHome: 保持现有营销页内容
    3. page.tsx: 根据 session 状态分流
       ```typescript
       const session = await auth();
       return session ? <LoggedInHome /> : <PublicHome />;
       ```
    4. Server Component 正确处理 (无客户端状态泄露)
  - **验收**: 手动 QA - 登录/登出切换正确
  - **估算**: M (2h)
  - **依赖**: T19

### Quality Gate

- [ ] **TQ03** 编写前端 E2E 冒烟测试
  - **产物**: `tests/e2e/activity-dashboard.spec.ts`
  - **范围**: 新建测试文件
  - **DoD**:
    ```typescript
    test('用户可以查看动态并生成报告', async ({ page }) => {
      // 1. 登录
      // 2. 进入首页，看到 ActivityDashboard
      // 3. 选择时间范围
      // 4. 如有缺失数据，点击获取
      // 5. 等待获取完成
      // 6. 点击"生成报告"
      // 7. 验证报告生成成功
    })
    ```
    1. 使用 Playwright
    2. 覆盖 happy path
    3. CI 可运行 (headless)
  - **验收**: `bunx playwright test` 通过
  - **估算**: M (3h)
  - **依赖**: T23

**M2 Checkpoint**:
- 首页登录后显示 ActivityDashboard
- 可以选择时间、获取数据、生成报告
- E2E 测试通过

**并行执行组 D**: T18, T20 (无相互依赖)

---

## M3: Cleanup + Polish (Day 9-10)

**目标**: 自动清理任务就绪，文档完善

### Data Cleanup

- [ ] **T24** 实现数据清理 Workflow + Schedule
  - **产物**:
    - `src/temporal/workflows.ts` 更新 (cleanupActivityDataWorkflow)
    - `src/temporal/schedules.ts` 更新
    - `src/workers/node/activities/cleanup.ts` (新建)
  - **范围**: 3 个文件
  - **DoD**:
    **Activity**:
    ```typescript
    export async function cleanupActivityBatch(input: {
      retentionDays: number;
      batchSize: number;
    }): Promise<{ deleted: number; hasMore: boolean }>
    ```

    **Workflow**:
    ```typescript
    export async function cleanupActivityDataWorkflow(input: {
      batchSize: number;
    }): Promise<{ activityItemsDeleted: number; coverageDeleted: number }>
    ```
    1. 分批删除: 每批 1000 条，批次间 sleep 5s
    2. 保留策略: ActivityItem 90 天, ActivityCoverage 90 天

    **Schedule**:
    ```typescript
    {
      id: 'cleanup-activity-data',
      cronExpression: '0 4 * * *',  // 04:00 UTC (避开 cleanupReports 的 03:00)
      jitterSeconds: 1800,
    }
    ```
  - **验收**:
    1. Schedule 在 Temporal UI 可见
    2. 手动触发清理，验证分批行为
  - **估算**: M (3h)
  - **依赖**: TQ02

### Documentation

- [ ] **T25** 创建回滚 Runbook + PR 模板
  - **产物**:
    - `docs/runbooks/activity-tracking-rollback.md`
    - `.github/PULL_REQUEST_TEMPLATE.md` (如不存在则新建)
  - **范围**: 新建/更新文档
  - **DoD**:
    **Runbook**:
    1. Schema 回滚步骤 (prisma migrate resolve)
    2. 数据恢复步骤 (从备份)
    3. Schedule 暂停/恢复步骤
    4. 紧急联系人

    **PR 模板**:
    ```markdown
    ## 变更描述

    ## 类型
    - [ ] Feature
    - [ ] Bugfix
    - [ ] Refactor

    ## Checklist
    - [ ] 本地测试通过
    - [ ] CI 通过
    - [ ] 文档更新 (如需要)
    - [ ] 回滚计划 (如需要)
    ```
  - **验收**: 团队 review 通过
  - **估算**: S (1h)
  - **依赖**: T24

**M3 Checkpoint**:
- Cleanup Schedule 正常运行
- Runbook 可用于紧急情况
- PR 模板规范化提交流程

---

## 依赖关系图

```
M0: Foundation
┌─────────────────────────────────────────────────────────────┐
│ T01 ─┬─► T02 ─┬─► T03 ──┐                                   │
│      │        └─► T05 ──┤                                   │
│      └─► T04 ───────────┤                                   │
│      └─► T06 ─► T07 ────┴─► TQ01                            │
└─────────────────────────────────────────────────────────────┘
                    │
                    ▼
M1: Backend MVP
┌─────────────────────────────────────────────────────────────┐
│ T08 ─┬─► T09 ──┐                                            │
│      ├─► T10 ──┼─► T13 ─┬─► T16 ──┐                         │
│      ├─► T11 ──┤        │         │                         │
│      └─► T12 ──┘        │         ├─► TQ02                  │
│                         │         │                         │
│ T14 ────────────────────┴─► T15 ──┤                         │
│                              T17 ─┘                         │
└─────────────────────────────────────────────────────────────┘
                    │
                    ▼
M2: Frontend + AI
┌─────────────────────────────────────────────────────────────┐
│ T18 ─► T19 ─► T23 ─► TQ03                                   │
│                                                             │
│ T20 ─► T21 ─► T22 (可与上方并行)                             │
└─────────────────────────────────────────────────────────────┘
                    │
                    ▼
M3: Cleanup + Polish
┌─────────────────────────────────────────────────────────────┐
│ T24 ─► T25                                                  │
└─────────────────────────────────────────────────────────────┘
```

---

## 估算汇总

| 估算 | 含义 | 任务数 |
|------|------|--------|
| S | < 2 小时 | 14 |
| M | 2-4 小时 | 12 |
| L | > 4 小时 | 2 |

| Milestone | 任务数 | 预计工时 |
|-----------|--------|----------|
| M0 | 8 | 2 天 |
| M1 | 11 | 3 天 |
| M2 | 7 | 3 天 |
| M3 | 2 | 1 天 |
| **总计** | **28** | **9 天** |

---

## 风险提醒

| 风险 | 触发条件 | 缓解措施 |
|------|----------|----------|
| GitHub API 配额耗尽 | 批量获取大量数据 | T09 实现主动速率限制 |
| 数据迁移丢失 | 直接修改 RepositoryUpdate | M3 后单独执行数据迁移 |
| 前端性能问题 | 大数据量渲染 | T19 使用虚拟列表 |
| Workflow 死锁 | 并发重复请求 | T16 使用 Workflow ID 去重 |

---

## 后续任务（本期不实现）

以下任务在本期完成后，作为下一期实施：

1. **RepositoryUpdate JSON 字段移除** - 需要数据迁移脚本
2. **定时获取任务** - 与现有 processDailyUpdates 集成
3. **Python Worker AI 功能确认** - 与 Node Worker 职责划分
4. **Temporal Search Attributes** - 增强可观测性
5. **性能基线建立** - k6 压测脚本
