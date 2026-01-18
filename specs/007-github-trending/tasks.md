# Tasks: GitHub Trending 功能

**Input**: 设计文档 `docs/007-github-trending/design.md`
**Branch**: `007-github-trending`

## 用户故事定义

| 故事 | 优先级 | 描述 |
|------|--------|------|
| US1 | P1 | 抓取 GitHub Trending 数据（仓库+开发者） |
| US2 | P2 | 实时进度显示与取消功能 |
| US3 | P3 | 前端展示（仓库列表、开发者列表、过滤器） |

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 可并行执行（不同文件，无依赖）
- **[Story]**: 所属用户故事 (US1, US2, US3)
- 包含准确的文件路径

---

## Phase 1: Setup (基础设施)

**Purpose**: 项目初始化和依赖配置

- [ ] T001 创建特性分支 `git checkout -b 007-github-trending`
- [ ] T002 [P] 安装依赖 cheerio 用于 HTML 解析 `bun add cheerio @types/cheerio`
- [ ] T003 [P] 创建 trending 组件目录结构 `src/components/trending/`

---

## Phase 2: Foundational (数据层)

**Purpose**: Prisma Schema 和类型定义，所有用户故事的基础

**⚠️ CRITICAL**: 必须完成此阶段后才能开始用户故事

- [ ] T004 新增 Trending 相关 Prisma 模型到 `prisma/schema.prisma`
  - TrendingGlobalSettings
  - TrendingFetchJob
  - TrendingRepo
  - TrendingDeveloper
  - TrendingProgressEvent
  - 枚举: TrendingJobStatus, TrendingDateRange, TrendingProgressEventType, TrendingProgressStepStatus
- [ ] T005 运行数据库迁移 `bunx prisma db push`
- [ ] T006 [P] 创建 Trending 类型定义文件 `src/temporal/interfaces/trending.ts`
  - TrendingRepoData
  - TrendingDeveloperData
  - TrendingFetchParams
  - TrendingFetchResult
  - TrendingProgressEvent
- [ ] T007 [P] 创建 tRPC Schema 定义 `src/server/api/schemas/trending.ts`
  - listReposSchema
  - listDevelopersSchema
  - triggerFetchSchema
  - subscribeProgressSchema

**Checkpoint**: 数据层就绪，可以开始用户故事开发

---

## Phase 3: User Story 1 - 抓取 GitHub Trending 数据 (Priority: P1) 🎯 MVP

**Goal**: 实现 GitHub Trending 仓库和开发者数据抓取，包含 LLM 中文介绍生成

**Independent Test**: 可以通过 Temporal UI 手动触发 workflow 验证抓取功能

### Implementation for User Story 1

#### 3.1 抓取核心逻辑

- [ ] T008 [US1] 实现 HTTP 请求工具函数 `src/workers/node/activities/trending.ts`
  - fetchWithRetry (指数退避重试)
  - buildTrendingUrl (URL 构建)
  - GITHUB_USER_AGENT 常量
- [ ] T009 [US1] 实现 Cheerio 解析函数 `src/workers/node/activities/trending.ts`
  - parseReposWithCheerio (解析仓库列表)
  - parseDevelopersWithCheerio (解析开发者列表)
- [ ] T010 [US1] 实现混合抓取策略 `src/workers/node/activities/trending.ts`
  - fetchTrendingRepos (主方案 Cheerio + 降级 Firecrawl)
  - fetchTrendingDevelopers

#### 3.2 LLM 中文介绍

- [ ] T011 [US1] 实现 LLM 生成函数 `src/workers/node/activities/trending.ts`
  - generateRepoIntro (单个仓库)
  - generateDeveloperIntro (单个开发者)
  - LLM Prompt 模板
- [ ] T012 [US1] 实现批量 LLM 处理 `src/workers/node/activities/trending.ts`
  - generateRepoIntrosBatch (每批 5 个，带降级)
  - generateDeveloperIntrosBatch

#### 3.3 数据存储

- [ ] T013 [US1] 实现任务管理 Activity `src/workers/node/activities/trending.ts`
  - startTrendingFetchJob (事务 + 锁防并发)
  - updateTrendingJobStatus
- [ ] T014 [US1] 实现数据保存 Activity `src/workers/node/activities/trending.ts`
  - saveTrendingData (批量保存仓库和开发者)

#### 3.4 Temporal Workflow

- [ ] T015 [US1] 实现 Trending Workflow `src/temporal/workflows.ts`
  - trendingFetchWorkflow
  - 步骤: startJob → fetchRepos → fetchDevelopers → generateIntros → save → complete
- [ ] T016 [US1] 导出 Trending Activities `src/workers/node/activities/index.ts`
  - 添加 trending activities 导出

#### 3.5 tRPC Router (基础)

- [ ] T017 [US1] 创建 Trending Router 文件 `src/server/api/routers/trending.ts`
  - triggerFetch mutation
  - getLatestJob query
  - listRepos query
  - listDevelopers query
- [ ] T018 [US1] 注册 Router 到 root `src/server/api/root.ts`
  - 添加 trendingRouter

**Checkpoint**: 核心抓取功能完成，可通过 API 触发抓取并查询数据

---

## Phase 4: User Story 2 - 实时进度显示与取消 (Priority: P2)

**Goal**: 实现实时进度推送和任务取消功能

**Independent Test**: 触发抓取后，通过订阅可看到实时进度更新；点击取消可中止任务

### Implementation for User Story 2

#### 4.1 进度事件发布

- [ ] T019 [US2] 实现进度发布 Activity `src/workers/node/activities/trending.ts`
  - publishTrendingProgress (先数据库后 Redis)
  - 支持 step 进度 (current/total)
- [ ] T020 [US2] 实现进度 Pub/Sub `src/lib/progress-pubsub.ts`
  - redisPublish 函数
  - 复用现有 arXiv 的 progress-pubsub 模式

#### 4.2 取消信号

- [ ] T021 [US2] 添加取消信号到 Workflow `src/temporal/workflows.ts`
  - cancelTrendingSignal 定义
  - setHandler 注册取消处理器
  - 每步检查 isCancelled 标志
  - handleCancellation 函数
- [ ] T022 [US2] 添加 cancelJob mutation `src/server/api/routers/trending.ts`
  - 发送 Temporal Signal 取消任务

#### 4.3 tRPC Subscription

- [ ] T023 [US2] 实现进度订阅 `src/server/api/routers/trending.ts`
  - subscribeProgress subscription (Redis 订阅)
  - getProgressHistory query (历史事件查询)

**Checkpoint**: 进度实时显示，取消功能可用

---

## Phase 5: User Story 3 - 前端展示 (Priority: P3)

**Goal**: 实现完整的前端 UI，包括仓库列表、开发者列表、过滤器和进度面板

**Independent Test**: 访问 /trending 页面，可查看数据、切换 Tab、过滤、触发抓取

### Implementation for User Story 3

#### 5.1 基础组件

- [ ] T024 [P] [US3] 创建 RepoCard 组件 `src/components/trending/RepoCard.tsx`
  - 渐变排名徽章
  - 仓库名称 (owner/repo)
  - 中文描述优先
  - 语言颜色圆点
  - Stars/Forks/Today 统计
  - 贡献者头像叠加
- [ ] T025 [P] [US3] 创建 DeveloperCard 组件 `src/components/trending/DeveloperCard.tsx`
  - 紫色渐变排名徽章
  - 头像
  - 名称/用户名
  - Sponsor 徽章
  - 热门仓库卡片
  - 中文介绍

#### 5.2 列表组件

- [ ] T026 [P] [US3] 创建 RepoList 组件 `src/components/trending/RepoList.tsx`
  - 列表渲染
  - 空状态
  - 加载状态
- [ ] T027 [P] [US3] 创建 DeveloperList 组件 `src/components/trending/DeveloperList.tsx`
  - 列表渲染
  - 空状态
  - 加载状态

#### 5.3 过滤器组件

- [ ] T028 [P] [US3] 创建 DateRangeSelector 组件 `src/components/trending/DateRangeSelector.tsx`
  - Daily/Weekly/Monthly 切换
  - 选中状态高亮
- [ ] T029 [P] [US3] 创建 LanguageFilter 组件 `src/components/trending/LanguageFilter.tsx`
  - 语言下拉选择
  - 常用编程语言列表
  - All Languages 选项

#### 5.4 进度和控制组件

- [ ] T030 [P] [US3] 创建 ProgressPanel 组件 `src/components/trending/ProgressPanel.tsx`
  - 复用 arXiv ProgressPanel 模式
  - 步骤状态显示
  - 耗时统计
  - 超时警告
- [ ] T031 [P] [US3] 创建 FetchButton 组件 `src/components/trending/FetchButton.tsx`
  - 立即获取按钮
  - 加载状态
  - 禁用状态（任务运行中）
- [ ] T032 [P] [US3] 创建 PageHeader 组件 `src/components/trending/PageHeader.tsx`
  - 标题
  - FetchButton
  - DateRangeSelector
  - LanguageFilter

#### 5.5 组件导出

- [ ] T033 [US3] 创建组件导出文件 `src/components/trending/index.ts`
  - 导出所有组件

#### 5.6 页面路由

- [ ] T034 [US3] 创建 Trending 页面布局 `src/app/trending/layout.tsx`
  - 布局配置
  - 元数据
- [ ] T035 [US3] 创建 Trending 主页面 `src/app/trending/page.tsx`
  - Tabs: 热门仓库 / 热门开发者
  - PageHeader
  - ProgressPanel (条件显示)
  - RepoList / DeveloperList
  - 状态管理 (dateRange, language)

#### 5.7 导航更新

- [ ] T036 [US3] 添加 Trending 导航入口 `src/components/layout/MainLayout.tsx`
  - 添加「Trending」菜单项
  - 图标和路由

**Checkpoint**: 完整 UI 可用，用户可以使用所有功能

---

## Phase 6: Polish & E2E 测试

**Purpose**: 测试、文档和优化

- [ ] T037 [P] 创建 E2E 测试文件 `e2e/trending.spec.ts`
  - 路由保护测试
  - 页面加载测试
  - 手动获取完整流程测试
  - 取消功能测试
  - Tab 切换测试
  - 时间范围选择器测试
  - 语言过滤器测试
- [ ] T038 运行 E2E 测试验证功能 `bun run test:e2e -- --grep "GitHub Trending"`
- [ ] T039 [P] 运行 lint 和类型检查 `bun run lint && bun run typecheck`
- [ ] T040 代码审查和优化
- [ ] T041 更新项目文档（如需要）

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1: Setup
    ↓
Phase 2: Foundational (数据层)
    ↓
    ├── Phase 3: US1 - 抓取数据 (MVP)
    │       ↓
    ├── Phase 4: US2 - 进度与取消
    │       ↓
    └── Phase 5: US3 - 前端展示
            ↓
        Phase 6: Polish & E2E
```

### User Story Dependencies

- **US1 (P1)**: 依赖 Phase 2 完成，无其他依赖 - **MVP 核心**
- **US2 (P2)**: 依赖 US1 完成（需要 Workflow 基础）
- **US3 (P3)**: 依赖 US1 完成（需要 API），可与 US2 并行部分工作

### Parallel Opportunities

**Phase 2 内部并行**:
```
T006 (类型定义) || T007 (tRPC Schema)
```

**US1 内部并行**:
```
T008 (HTTP 工具) → T009 (解析函数) → T010 (抓取策略)
                ↘
                  T011 (LLM 单个) → T012 (LLM 批量)
```

**US3 组件并行**:
```
T024 (RepoCard) || T025 (DeveloperCard) || T026 (RepoList) || T027 (DeveloperList)
T028 (DateRangeSelector) || T029 (LanguageFilter) || T030 (ProgressPanel) || T031 (FetchButton)
```

---

## Implementation Strategy

### MVP First (US1 Only)

1. 完成 Phase 1: Setup
2. 完成 Phase 2: Foundational
3. 完成 Phase 3: US1 - 抓取数据
4. **STOP and VALIDATE**: 通过 API/Temporal UI 验证抓取功能
5. 部署/演示 MVP

### Incremental Delivery

1. Setup + Foundational → 数据层就绪
2. 添加 US1 → 测试抓取 → 部署 (MVP!)
3. 添加 US2 → 测试进度/取消 → 部署
4. 添加 US3 → 测试 UI → 部署
5. 添加 E2E 测试 → 验证全流程

---

## Task Summary

| Phase | 任务数 | 并行任务 |
|-------|--------|----------|
| Phase 1: Setup | 3 | 2 |
| Phase 2: Foundational | 4 | 2 |
| Phase 3: US1 | 11 | 0 |
| Phase 4: US2 | 5 | 0 |
| Phase 5: US3 | 13 | 9 |
| Phase 6: Polish | 5 | 2 |
| **Total** | **41** | **15** |

---

## Notes

- [P] 任务可并行（不同文件，无依赖）
- [Story] 标签映射到特定用户故事
- 每个用户故事应可独立完成和测试
- 提交后验证每个检查点
- 优先完成 MVP (US1) 后再扩展
