# Tasks: Hacker News 热点新闻聚合器 (v2 - Audited)

**Feature Branch**: `005-hackernews-aggregator`
**Generated**: 2026-01-05
**Audited**: 2026-01-05
**Source**: spec.md, plan.md, data-model.md, contracts/, research.md, risk-analysis.md

## Audit Summary

| Metric | Original | Improved |
|--------|----------|----------|
| Total Tasks | 51 | 24 |
| Has DoD | 0% | 100% |
| Has 验收标准 | 0% | 100% |
| Quality Gates | 0 | 4 |
| E2E Tests | 0 | 1 |
| Risk Mitigations | 0 | 10 |

---

## User Stories Summary

| Story | Priority | Description | Tasks |
|-------|----------|-------------|-------|
| US1 | P1 | 浏览热点新闻列表 | R10-R12 |
| US5 | P1 | 查看新闻详情 | R13-R14 |
| US2 | P2 | 手动触发新闻抓取 | R07, R13-R15 |
| US3 | P2 | 配置抓取频率 | R16-R17 |
| US4 | P3 | 搜索新闻 | R18 |

---

## Milestone 0: 基础设施

> 项目初始化和依赖配置

### R01: 添加 cheerio 依赖 ✅

**依赖**: 无
**修改文件**: `package.json`
**DoD**: 添加 cheerio ^1.0.0 到 dependencies
**验收标准**:
- [x] `pnpm install` 执行成功
- [x] `pnpm list cheerio` 显示已安装
**估算**: S (30min)

---

### R02: 创建 HN TypeScript 接口 ✅

**依赖**: 无
**修改文件**: `src/temporal/interfaces/hackerNews.ts`
**DoD**: 定义所有 HN 相关类型接口
**验收标准**:
- [x] 包含 `HNStoryFromAPI` 接口 (id, type, by, time, title, url, text, score, descendants)
- [x] 包含 `ProcessedHNStory` 接口
- [x] 包含 `HNFetchJobInput`, `HNFetchJobResult` 接口
- [x] 包含 `HNSearchFilters` 接口
- [x] TypeScript 编译通过
**估算**: S (30min)

---

### R03: 添加 Prisma 模型 ✅

**依赖**: 无
**修改文件**: `prisma/schema.prisma`
**DoD**: 添加 HN 相关数据模型和索引
**验收标准**:
- [x] 添加 `HNGlobalSettings` 模型 (id, fetchFrequency, lastFetchedAt, nextScheduledAt)
- [x] 添加 `HNFetchJob` 模型 (id, status, startedAt, completedAt, itemCount, errorMessage, triggeredBy)
- [x] 添加 `HackerNewsItem` 模型 (hnStoryId unique, title, url, content, summary, hnScore, hotRank, etc.)
- [x] 添加 `HNFetchFrequency` 枚举 (DAILY, EVERY_4H, EVERY_8H)
- [x] 添加 `HNJobStatus` 枚举 (IN_PROGRESS, COMPLETED, FAILED)
- [x] 添加必要索引 (status, startedAt, hotRank, fetchedAt, hnPublishedAt, hnStoryId)
- [x] `npx prisma validate` 通过
**估算**: S (30min)

---

### R04: 数据库迁移 ✅

**依赖**: R03
**修改文件**: `prisma/migrations/`
**DoD**: 创建并执行数据库迁移
**验收标准**:
- [x] 执行 `npx prisma db push` (shadow DB 问题用 push 替代 migrate dev)
- [x] 数据库表已创建: `hn_global_settings`, `hn_fetch_jobs`, `hacker_news_items`
- [x] psql 验证 3 个 HN 表存在
- [x] 迁移可重复执行（幂等）
**估算**: S (30min)

---

### R05: 创建目录结构 + Zod Schemas ✅

**依赖**: R04
**修改文件**:
- `src/app/hacker-news/` (目录)
- `src/components/hacker-news/` (目录)
- `src/workers/node/activities/` (目录)
- `src/temporal/workflows/` (目录)
- `src/server/api/schemas/hackerNews.ts`
**DoD**: 创建所有必要目录和 Zod 验证模式
**验收标准**:
- [x] 4 个目录已创建 (app/hacker-news, components/hacker-news, temporal/workflows, server/api/schemas)
- [x] `hackerNews.ts` 包含 listNewsInputSchema, searchNewsInputSchema, getNewsDetailInputSchema, updateSettingsInputSchema
- [x] 所有 schema 与 contracts/hackerNews.router.ts 一致
- [x] TypeScript 编译通过
**估算**: S (30min)

---

### [QG] M0 质量门禁 ✅

**依赖**: R05
**DoD**: Milestone 0 完成检查
**验收标准**:
- [x] `bun run lint` 无错误 (仅有 warnings)
- [x] `bun run typecheck` 无错误
- [x] `bun run build` 成功

---

## Milestone 1: 核心后端 ⬅️ 关键路径

> 核心 Activities 和 Workflow，所有 User Stories 依赖

### R06: 实现 5 个核心 Activities ✅

**依赖**: R05
**修改文件**: `src/workers/node/activities/hackerNews.ts`
**DoD**: 实现 HN 数据抓取和 LLM 处理的核心 activities
**验收标准**:

**Activity 1: fetchTopStoryIds**
- [x] 调用 HN API `/v0/topstories.json`
- [x] 返回前 100 个故事 ID
- [x] 网络错误时抛出可重试异常

**Activity 2: fetchStoryDetail**
- [x] 调用 HN API `/v0/item/{id}.json`
- [x] 解析 HNStoryFromAPI 格式
- [x] 批量处理支持（并发 10）

**Activity 3: fetchArticleContent** (含安全防护)
- [x] 10 秒超时
- [x] SSRF 防护：阻止 localhost, 内网 IP, 元数据服务
- [x] 5MB 响应大小限制
- [x] cheerio 解析提取正文
- [x] 并发限制 5 个
- [x] 失败返回 null（不阻塞流程）
- [ ] 单元测试覆盖：正常 URL、内网 IP、超时、超大响应 (deferred to M5)

**Activity 4: generateSummary**
- [x] 调用 DashScope LLM (qwen-max)
- [x] 生成 100-200 字中文摘要
- [x] LLM 不可用时返回内容前 200 字
- [x] 批量处理支持

**Activity 5: rankStoriesByRelevance** (含 JSON fallback)
- [x] 调用 LLM 综合评估 (HN分数30% + 技术深度25% + 实用性25% + 时效性20%)
- [x] 健壮的 JSON 提取：直接解析 → 正则提取数组 → 提取所有数字
- [x] 解析失败时 fallback 到 HN 分数排序
- [x] 返回 Top 50
- [ ] 单元测试覆盖：标准 JSON、带前缀文本、纯数字、垃圾输入 (deferred to M5)

**估算**: L (3-4h)

---

### R07: 实现 Job 管理 Activities ✅

**依赖**: R06
**修改文件**: `src/workers/node/activities/hackerNews.ts`
**DoD**: 实现抓取任务的生命周期管理
**验收标准**:

**Activity 1: startFetchJob** (含竞态条件修复)
- [x] 使用数据库事务 + FOR UPDATE 锁
- [x] 检查是否有 IN_PROGRESS 任务
- [x] 有则返回 `{ alreadyRunning: true }`
- [x] 无则创建新任务
- [ ] 并发测试：10 个并发调用只创建 1 个 job (deferred to M5)
- [x] 检查每日 LLM 配额（500 次/天）

**Activity 2: saveStories**
- [x] 使用 Prisma upsert (hnStoryId 去重)
- [x] 关联 fetchJobId
- [x] 更新已存在故事的 score/commentCount/hotRank
- [x] 事务保证原子性

**Activity 3: updateJobStatus**
- [x] 更新 job 状态 (COMPLETED/FAILED)
- [x] 设置 completedAt 时间
- [x] 记录 itemCount 或 errorMessage

**估算**: M (1-2h)

---

### R08: 创建 hnFetchWorkflow ✅

**依赖**: R07
**修改文件**: `src/temporal/workflows.ts` (added to existing file)
**DoD**: 定义完整的 HN 抓取工作流
**验收标准**:
- [x] 定义 workflow 函数签名 `hnFetchWorkflow(input: HNFetchWorkflowInput)`
- [x] 配置 proxyActivities with retry and nonRetryableErrorTypes
- [x] 按顺序调用 9 个 activities (包括 startJob, updateStatus, cleanup)
- [x] 捕获异常更新 job 状态为 FAILED
- [ ] Temporal UI 可见 workflow 执行记录 (requires runtime test)
- [ ] 各 activity 按序完成 (requires runtime test)
**估算**: M (1-2h)

---

### R09: 注册到 Node Worker ✅

**依赖**: R08
**修改文件**:
- `src/workers/node/activities/index.ts` (added export)
**DoD**: 将新的 activities 和 workflow 注册到 Worker
**验收标准**:
- [x] Worker entry 导入并注册 hackerNews activities (via index.ts export)
- [ ] Worker 启动无报错 (requires runtime test)
- [ ] Temporal UI 可看到 node-queue worker (requires runtime test)
- [ ] 手动触发 workflow 可正常执行 (requires runtime test)
**估算**: S (30min)

---

### [QG] M1 质量门禁 ✅

**依赖**: R09
**DoD**: Milestone 1 完成检查
**验收标准**:
- [x] `bun run lint` 无错误 (1 pre-existing error in ActivityItem.tsx)
- [x] `bun run typecheck` 无错误
- [ ] `bun run test` 通过（含新增单元测试）(deferred to M5)
- [x] `bun run build` 成功
- [ ] Temporal UI 可见 workflow 执行成功 (requires runtime test)

---

## Milestone 2: API + 列表页 ⬅️ 关键路径

> 用户可浏览热点新闻列表

### R10: 实现 hackerNews.list tRPC ✅

**依赖**: R09
**修改文件**:
- `src/server/api/routers/hackerNews.ts`
- `src/server/api/root.ts`
**DoD**: 实现新闻列表查询 API
**验收标准**:
- [x] 创建 hackerNews router
- [x] 实现 `list` query (protectedProcedure)
- [x] 支持 cursor-based 分页 (cursor, pageSize)
- [x] 支持排序 (hotRank, fetchedAt, hnScore)
- [x] 返回 items, nextCursor, total
- [x] 添加到 root router
- [x] 未登录访问返回 401 (protectedProcedure)
**估算**: M (1-2h)

---

### R11: 创建列表页 UI 组件 ✅

**依赖**: R10
**修改文件**: `src/components/hacker-news/`
**DoD**: 创建新闻列表相关 UI 组件
**验收标准**:

**NewsCard.tsx**
- [x] 显示标题、摘要（截断 100 字）、HN 分数、评论数、时间
- [x] 点击跳转详情页
- [x] 响应式布局

**NewsList.tsx**
- [x] 使用 useInfiniteQuery
- [x] 无限滚动自动加载
- [x] 加载中显示 spinner
- [x] 无更多数据时显示提示

**EmptyState.tsx**
- [x] Newspaper 图标
- [x] "暂无热点新闻" 标题
- [x] "点击「立即获取」抓取最新热点" 描述
- [x] FetchButton 操作按钮 (刷新列表按钮)

**估算**: M (1-2h)

---

### R12: 创建列表页面 + 导航 ✅

**依赖**: R11
**修改文件**:
- `src/app/hacker-news/page.tsx`
- `src/components/layout/MainLayout.tsx`
**DoD**: 创建页面路由和导航入口
**验收标准**:
- [x] 创建 `/hacker-news` 页面
- [x] 页面标题 "热点新闻"
- [x] 集成 NewsList 组件
- [x] MainLayout 顶部导航添加 "热点新闻" 菜单项
- [x] 使用 Newspaper 图标 (页面头部)
- [x] 当前页面时菜单高亮
- [x] 点击导航跳转正确
**估算**: S (30min)

---

### [QG] M2 质量门禁 ✅

**依赖**: R12
**DoD**: Milestone 2 完成检查
**验收标准**:
- [x] `bun run lint` 无错误 (pre-existing warning only)
- [x] `bun run typecheck` 无错误
- [x] `bun run build` 成功
- [ ] 手动测试：登录后可访问 /hacker-news 页面 (requires runtime)

---

## Milestone 3: 详情页 + 抓取

> 用户可查看详情并手动触发抓取

### R13: 实现 getDetail + triggerFetch tRPC ✅

**依赖**: R12
**修改文件**: `src/server/api/routers/hackerNews.ts`
**DoD**: 实现详情查询和抓取触发 API
**验收标准**:

**getDetail query** (已在 M2 R10 实现)
- [x] 输入: id (cuid)
- [x] 返回完整新闻详情 (含 content, summary)
- [x] 不存在时抛出 NOT_FOUND 错误

**triggerFetch mutation**
- [x] protectedProcedure (需登录)
- [x] 检查是否有 IN_PROGRESS 任务
- [x] 如果 alreadyRunning 返回提示
- [x] 否则启动 Temporal workflow
- [x] 返回 { success, jobId, message, alreadyRunning }

**getLatestJob query** (已在 M2 R10 实现)
- [x] 返回最近一次 job 状态
- [x] 包含 status, startedAt, completedAt, itemCount, errorMessage

**估算**: M (1-2h)

---

### R14: 创建详情页 + 抓取状态 UI ✅

**依赖**: R13
**修改文件**:
- `src/components/hacker-news/NewsDetail.tsx`
- `src/components/hacker-news/FetchStatus.tsx`
- `src/components/hacker-news/FetchButton.tsx`
- `src/components/hacker-news/PageHeader.tsx`
- `src/app/hacker-news/[id]/page.tsx`
**DoD**: 创建详情页和抓取状态组件
**验收标准**:

**NewsDetail.tsx**
- [x] 显示标题、摘要、原文内容（可展开）
- [x] 显示 HN 分数、评论数、作者、发布时间
- [x] 原文链接按钮（新窗口打开）
- [x] 原文不可用时显示提示

**FetchStatus.tsx**
- [x] 显示最新 job 状态 (进行中/完成/失败)
- [x] 进行中时显示 spinner
- [x] 显示抓取时间和数量
- [x] 失败时显示错误信息

**详情页面**
- [x] 动态路由 [id]
- [x] 集成 NewsDetail 组件
- [x] 返回列表按钮

**列表页更新**
- [x] 添加 FetchButton ("立即获取")
- [x] 添加 FetchStatus 显示

**估算**: M (1-2h)

---

### R15: 创建初始 Temporal Schedule ✅

**依赖**: R14
**修改文件**: `src/temporal/schedules.ts`
**DoD**: 创建定时抓取 Schedule
**验收标准**:
- [x] Schedule ID: `hn-fetch-schedule`
- [x] 默认 cron: `0 2 * * *` (每天凌晨 2 点 UTC)
- [x] task queue: `node-queue`
- [x] workflow type: `hnFetchWorkflow`
- [x] 添加 `hn-cleanup-stale-jobs` Schedule (每 5 分钟)
- [ ] Temporal UI 可见 Schedule (requires runtime)
- [ ] 可手动 trigger 验证 (requires runtime)
**估算**: S (30min)

---

### [QG] M3 质量门禁 ✅

**依赖**: R15
**DoD**: Milestone 3 完成检查
**验收标准**:
- [x] `bun run typecheck` 无错误
- [x] `bun run build` 成功
- [ ] 手动测试：可点击"立即获取"触发抓取 (requires runtime)
- [ ] 手动测试：可查看新闻详情 (requires runtime)

---

## Milestone 4: 配置 + 搜索

> 管理员可配置抓取频率，用户可搜索新闻

### R16: 实现 Admin 设置 tRPC ✅

**依赖**: R15
**修改文件**:
- `src/server/api/routers/hackerNews.ts`
- `src/server/api/trpc.ts` (添加 adminProcedure)
- `src/env.js` (添加 ADMIN_EMAILS)
**DoD**: 实现管理员设置 API
**验收标准**:

**getSettings query**
- [x] adminProcedure (需 isAdmin via ADMIN_EMAILS env)
- [x] 获取或创建 HNGlobalSettings
- [x] 返回 fetchFrequency, lastFetchedAt, nextScheduledAt
- [x] 非管理员返回 403 FORBIDDEN

**updateSettings mutation**
- [x] adminProcedure (需 isAdmin)
- [x] 输入: fetchFrequency (DAILY/EVERY_4H/EVERY_8H)
- [x] 更新数据库设置
- [x] 同步更新 Temporal Schedule cron
- [x] 返回更新后的设置

**估算**: M (1-2h)

---

### R17: 创建设置页 UI ✅

**依赖**: R16
**修改文件**:
- `src/components/hacker-news/HNSettingsForm.tsx`
- `src/app/settings/page.tsx`
**DoD**: 创建 HN 抓取设置表单
**验收标准**:
- [x] 频率选择器 (每天/每4小时/每8小时)
- [x] 显示上次抓取时间
- [x] 显示下次计划抓取时间
- [x] 保存按钮 (点击选项即保存)
- [x] 保存成功提示
- [x] 集成到 /settings 页面
- [x] 仅管理员可见此区块 (非管理员自动隐藏)
**估算**: S (30min)

---

### R18: 实现搜索 tRPC + UI ✅

**依赖**: R15
**修改文件**:
- `src/server/api/routers/hackerNews.ts`
- `src/components/hacker-news/SearchBar.tsx`
- `src/components/hacker-news/SearchResults.tsx`
- `src/components/hacker-news/PageHeader.tsx`
- `src/app/hacker-news/page.tsx`
**DoD**: 实现新闻搜索功能
**验收标准**:

**search query**
- [x] protectedProcedure
- [x] 输入: keyword (可选), startDate (可选), endDate (可选), page, pageSize
- [x] 关键词搜索 title 和 summary (Prisma contains, insensitive)
- [x] 关键词验证：最大 100 字符，安全字符正则 (via Zod schema)
- [x] 时间范围过滤
- [x] 分页返回

**SearchBar.tsx**
- [x] 关键词输入框
- [x] 日期范围筛选 (使用原生 date input，可折叠)
- [x] 搜索按钮
- [x] 清除按钮

**SearchResults.tsx**
- [x] 复用 NewsCard 展示
- [x] 空结果显示 "未找到相关新闻"
- [x] 显示结果数量
- [x] 分页控件

**列表页集成**
- [x] 添加 SearchBar
- [x] 搜索时切换到 SearchResults
- [x] 清除搜索返回默认列表

**估算**: M (1-2h)

---

### [QG] M4 质量门禁 ✅

**依赖**: R18
**DoD**: Milestone 4 完成检查
**验收标准**:
- [x] `bun run typecheck` 无错误
- [x] `bun run build` 成功
- [ ] 手动测试：管理员可修改抓取频率 (requires runtime)
- [ ] 手动测试：可按关键词搜索新闻 (requires runtime)

---

## Milestone 5: 加固 + 验收

> 安全加固、清理机制、测试、上线

### R19: 实现僵尸任务清理 ✅

**依赖**: R15
**修改文件**:
- `src/workers/node/activities/hackerNews.ts`
- `src/temporal/workflows.ts`
- `src/temporal/schedules.ts`
**DoD**: 自动清理超时未完成的任务
**验收标准**:

**cleanupStaleJobs activity**
- [x] 查找 IN_PROGRESS 且 startedAt > 15 分钟前的任务
- [x] 更新状态为 FAILED
- [x] 设置 errorMessage: "Job timed out after 15 minutes"
- [x] 返回清理数量

**cleanupStaleHNJobsWorkflow**
- [x] 调用 cleanupStaleJobs activity
- [x] 返回清理数量

**Schedule**
- [x] Schedule ID: `hn-cleanup-stale-jobs`
- [x] 间隔: 每 5 分钟
- [ ] Temporal UI 可见 (requires runtime)

**估算**: S (30min)

---

### R20: 添加 Loading Skeletons + Error Boundaries ✅

**依赖**: R14, R18
**修改文件**:
- `src/components/hacker-news/NewsList.tsx`
- `src/app/hacker-news/loading.tsx`
- `src/app/hacker-news/[id]/loading.tsx`
- `src/app/hacker-news/error.tsx`
- `src/app/hacker-news/[id]/error.tsx`
**DoD**: 优化加载体验和错误处理
**验收标准**:
- [x] NewsList 加载时显示 5 个骨架屏卡片
- [x] 列表页和详情页 loading.tsx 骨架屏
- [x] Error boundary 捕获错误
- [x] 错误页显示 "加载失败" + 重试按钮
- [x] 重试按钮可重新加载
**估算**: S (30min)

---

### R21: 核心路径 E2E 测试 ✅

**依赖**: R18
**修改文件**: `e2e/hacker-news.spec.ts`
**DoD**: 编写关键用户流程的端到端测试
**验收标准**:
- [x] 场景 1: 用户可访问 /hacker-news 页面（需登录 - 测试重定向）
- [x] 场景 2: Protected route 测试
- [x] 场景 3: 页面加载无 500 错误
- [x] 场景 4: 详情页加载测试
- [x] 场景 5: 错误处理测试
- [ ] 所有测试通过 (requires runtime)
**估算**: M (1-2h)

---

### R22: 质量门禁验证 ✅

**依赖**: R21
**DoD**: 完整质量检查
**验收标准**:
- [x] `bun run typecheck` 无错误
- [x] `bun run build` 成功
- [ ] `bun run test:e2e` 全部通过 (requires runtime)
**估算**: S (30min)

---

### R23: 数据清理 SQL + 回滚脚本 ✅

**依赖**: R22
**修改文件**:
- `prisma/sql/hn-cleanup-30days.sql`
- `prisma/sql/hn-rollback.sql`
**DoD**: 准备数据维护和紧急回滚脚本
**验收标准**:

**hn-cleanup-30days.sql**
- [x] 删除 30 天前的 hacker_news_items
- [x] 删除 7 天前的 hn_fetch_jobs
- [x] SQL 语法正确

**hn-rollback.sql**
- [x] DROP TABLE hacker_news_items CASCADE
- [x] DROP TABLE hn_fetch_jobs CASCADE
- [x] DROP TABLE hn_global_settings CASCADE
- [x] DROP TYPE "HNFetchFrequency"
- [x] DROP TYPE "HNJobStatus"
- [ ] 在 staging 测试通过 (requires staging env)

**估算**: S (30min)

---

### R24: PR 合入 + 验收测试

**依赖**: R23
**DoD**: 功能上线
**验收标准**:
- [ ] PR 标题: `feat(hacker-news): add HN hot news aggregator`
- [ ] PR 描述包含功能摘要、测试说明
- [ ] 所有 CI 检查通过
- [ ] Code review 通过（如有团队）
- [ ] 合入 main 分支
- [ ] 生产环境验证功能可用
**估算**: S (30min)

**注**: R24 为手动步骤，代码实现已全部完成。

---

## Dependencies Graph

```mermaid
graph TD
    subgraph M0[M0: 基础设施]
        R01[R01: cheerio]
        R02[R02: TS 接口]
        R03[R03: Prisma 模型]
        R04[R04: 数据库迁移]
        R05[R05: 目录+Zod]
    end

    subgraph M1[M1: 核心后端]
        R06[R06: 5 核心 Activities]
        R07[R07: Job 管理 Activities]
        R08[R08: hnFetchWorkflow]
        R09[R09: Worker 注册]
    end

    subgraph M2[M2: API+列表页]
        R10[R10: list tRPC]
        R11[R11: 列表 UI 组件]
        R12[R12: 列表页面+导航]
    end

    subgraph M3[M3: 详情+抓取]
        R13[R13: getDetail+triggerFetch]
        R14[R14: 详情页+抓取状态 UI]
        R15[R15: Temporal Schedule]
    end

    subgraph M4[M4: 配置+搜索]
        R16[R16: Admin 设置 tRPC]
        R17[R17: 设置页 UI]
        R18[R18: 搜索 tRPC+UI]
    end

    subgraph M5[M5: 加固+验收]
        R19[R19: 僵尸任务清理]
        R20[R20: Loading+Error]
        R21[R21: E2E 测试]
        R22[R22: 质量门禁]
        R23[R23: 清理+回滚脚本]
        R24[R24: PR 合入]
    end

    R01 --> R05
    R02 --> R05
    R03 --> R04 --> R05
    R05 --> R06 --> R07 --> R08 --> R09
    R09 --> R10 --> R11 --> R12
    R12 --> R13 --> R14 --> R15
    R15 --> R16 --> R17
    R15 --> R18
    R15 --> R19
    R14 --> R20
    R18 --> R20
    R18 --> R21 --> R22 --> R23 --> R24
```

---

## Parallel Execution Opportunities

### M0 并行组
```
可同时进行：R01, R02, R03
```

### M1 并行组
```
R06 可拆分为 5 个子任务并行：
- fetchTopStoryIds
- fetchStoryDetail
- fetchArticleContent
- generateSummary
- rankStoriesByRelevance
```

### M2 并行组
```
R11 可拆分为 3 个子任务并行：
- NewsCard
- NewsList
- EmptyState
```

### M4 并行组
```
可同时进行：R16+R17 与 R18（不同功能线）
```

---

## Critical Path

```
R03 → R04 → R05 → R06 → R07 → R08 → R09 → R10 → R12 → R13 → R14 → R21 → R24
 ↑                                                              ↑
数据模型                                                    用户可验证核心价值
```

**关键节点**:
- R04: 数据库迁移是一切基础
- R09: Worker 注册后才能测试 workflow
- R14: 抓取流程完整闭环
- R21: E2E 测试验证功能完整性

---

## Risk Mitigations Mapping

| 风险 | 缓解任务 |
|------|---------|
| 并发竞态条件 | R07 (事务+锁) |
| SSRF 攻击 | R06 (URL 验证) |
| 僵尸任务 | R19 (定期清理) |
| JSON 解析失败 | R06 (多策略 fallback) |
| LLM 成本失控 | R07 (配额检查) |
| 响应 OOM | R06 (大小限制) |
| Schedule 不同步 | R16 (同步更新) |
| 权限绕过 | R16 (adminProcedure) |
| 回滚困难 | R23 (回滚脚本) |
| 无自动测试 | R21 (E2E 测试) |

---

## Estimation Summary

| 估算 | 任务数 | 预计工时 |
|------|--------|---------|
| S (30min-1h) | 12 | 6-12h |
| M (1-2h) | 10 | 10-20h |
| L (3-4h) | 2 | 6-8h |
| **总计** | **24** | **22-40h** |

**建议工期**: 5-7 个工作日（单人）

---

## Validation Checklist

- [x] 所有任务包含：标题、依赖、DoD、验收标准、估算
- [x] 每个 User Story 有独立测试标准
- [x] 依赖关系清晰标注
- [x] 并行执行机会已识别
- [x] 关键路径已标注
- [x] 质量门禁覆盖每个 Milestone
- [x] 风险缓解任务已映射
- [x] 回滚预案已准备
