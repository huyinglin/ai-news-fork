# Tasks: GitHub 动态追踪与简报生成系统

**Input**: 设计文档 `docs/plans/2026-01-04-activity-tracking-design.md` (v2.0)
**Prerequisites**: 设计文档、技术审查报告已完成

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## User Stories (从设计文档提取)

| ID | 用户故事 | 优先级 |
|----|----------|--------|
| US1 | 数据模型与安全基础设施 | P1 |
| US2 | 按时间段查询已有动态 | P1 |
| US3 | 获取缺失时间段数据 | P1 |
| US4 | 按仓库分组展示动态 | P2 |
| US5 | 生成 AI 简报 | P2 |
| US6 | 首页改造 (登录/未登录分流) | P2 |
| US7 | 定期数据清理 | P3 |

---

## Phase 1: Setup (项目配置)

**Purpose**: 安装依赖、配置工具

- [ ] T001 [P] 安装 isomorphic-dompurify 依赖 `bun add isomorphic-dompurify && bun add -D @types/dompurify`
- [ ] T002 [P] 安装 @upstash/ratelimit 依赖 `bun add @upstash/ratelimit @upstash/redis`
- [ ] T003 [P] 安装 @tanstack/react-virtual 依赖 `bun add @tanstack/react-virtual`

**Checkpoint**: 依赖安装完成

---

## Phase 2: Foundational (阻塞性基础设施)

**Purpose**: 核心基础设施，必须在所有用户故事之前完成

**⚠️ CRITICAL**: 所有用户故事依赖此阶段完成

### 数据模型更新

- [ ] T004 添加 ActivityType 和 ActivityState 枚举到 `prisma/schema.prisma`
- [ ] T005 添加 ActivityItem 模型到 `prisma/schema.prisma` (包含所有索引和约束)
- [ ] T006 添加 ActivityCoverage 模型到 `prisma/schema.prisma`
- [ ] T007 修改 RepositoryUpdate 模型移除冗余 JSON 字段 `prisma/schema.prisma`
- [ ] T008 更新 Subscription 模型添加新关系 `prisma/schema.prisma`
- [ ] T009 运行数据库迁移 `npx prisma db push`

### 安全基础设施

- [ ] T010 [P] 创建 Token 加密工具 `src/lib/crypto.ts` (AES-256-GCM)
- [ ] T011 [P] 创建 XSS 清理工具 `src/lib/sanitize.ts` (DOMPurify)
- [ ] T012 [P] 创建 Rate Limiting 配置 `src/lib/rate-limit.ts`
- [ ] T013 [P] 创建授权检查中间件 `src/server/api/middleware/auth-check.ts`
- [ ] T014 [P] 创建 Rate Limit 中间件 `src/server/api/middleware/rate-limit.ts`
- [ ] T015 添加安全相关环境变量到 `src/env.js` (ENCRYPTION_KEY, UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN)

### Temporal 类型定义

- [ ] T016 添加 ActivityItem 相关类型到 `src/temporal/interfaces.ts`
- [ ] T017 添加 Workflow 输入/输出类型到 `src/temporal/interfaces.ts`

**Checkpoint**: 基础设施就绪，可以开始用户故事开发

---

## Phase 3: User Story 1 - 数据模型与安全基础设施 (Priority: P1) 🎯 MVP

**Goal**: ActivityItem 的存取操作，带安全防护

**Independent Test**: 能够通过 Activity 函数存取 ActivityItem 数据

### Implementation for User Story 1

- [ ] T018 [P] [US1] 创建 GitHub 数据获取 Activity `src/workers/node/activities/github.ts` (添加按天获取方法)
- [ ] T019 [P] [US1] 创建 ActivityItem 存取 Activity `src/workers/node/activities/activity.ts`
- [ ] T020 [P] [US1] 创建数据清理 Activity `src/workers/node/activities/sanitize.ts` (XSS 防护)
- [ ] T021 [US1] 创建 Coverage 检查 Activity `src/workers/node/activities/coverage.ts`

**Checkpoint**: 基础 Activity 函数可用

---

## Phase 4: User Story 2 - 按时间段查询已有动态 (Priority: P1)

**Goal**: 用户可以查询指定时间段内的已有动态数据

**Independent Test**: 调用 `activity.getByDateRange` 返回正确的动态列表和覆盖情况

### Implementation for User Story 2

- [ ] T022 [US2] 创建 activityRouter 基础结构 `src/server/api/routers/activity.ts`
- [ ] T023 [US2] 实现 `getByDateRange` Query `src/server/api/routers/activity.ts`
- [ ] T024 [US2] 实现 `getGroupedByRepo` Query `src/server/api/routers/activity.ts`
- [ ] T025 [US2] 实现 `getTimeline` Query `src/server/api/routers/activity.ts`
- [ ] T026 [US2] 实现覆盖情况计算函数 `src/server/api/routers/activity.ts`
- [ ] T027 [US2] 注册 activityRouter 到 appRouter `src/server/api/root.ts`

**Checkpoint**: 查询 API 可用

---

## Phase 5: User Story 3 - 获取缺失时间段数据 (Priority: P1)

**Goal**: 用户可以触发获取缺失的时间段数据，并轮询状态

**Independent Test**: 调用 `fetchMissingData` 启动 Workflow，`getFetchStatus` 返回状态

### Implementation for User Story 3

- [ ] T028 [US3] 创建 `fetchActivityByDateWorkflow` Workflow `src/temporal/workflows.ts`
- [ ] T029 [US3] 添加 Rate Limit 感知重试逻辑到 Workflow `src/temporal/workflows.ts`
- [ ] T030 [US3] 实现 `fetchMissingData` Mutation `src/server/api/routers/activity.ts`
- [ ] T031 [US3] 实现 `getFetchStatus` Query `src/server/api/routers/activity.ts`
- [ ] T032 [US3] 添加 Workflow ID 去重逻辑 (`REJECT_DUPLICATE`) `src/server/api/routers/activity.ts`

**Checkpoint**: 数据获取流程可用

---

## Phase 6: User Story 4 - 按仓库分组展示动态 (Priority: P2)

**Goal**: 前端展示按仓库分组的动态列表

**Independent Test**: 动态列表页面正确渲染，按仓库分组显示

### Implementation for User Story 4

- [ ] T033 [P] [US4] 创建 ActivityItem 组件 `src/components/activity/ActivityItem.tsx`
- [ ] T034 [P] [US4] 创建 RepoActivityCard 组件 `src/components/activity/RepoActivityCard.tsx`
- [ ] T035 [P] [US4] 创建 ActivityTypeFilter 组件 `src/components/activity/ActivityTypeFilter.tsx`
- [ ] T036 [P] [US4] 创建 MissingDataAlert 组件 `src/components/activity/MissingDataAlert.tsx`
- [ ] T037 [P] [US4] 创建 FetchProgress 组件 `src/components/activity/FetchProgress.tsx`
- [ ] T038 [US4] 创建 ActivityDashboard 主容器 `src/components/activity/ActivityDashboard.tsx`
- [ ] T039 [US4] 集成数据获取与状态轮询逻辑 `src/components/activity/ActivityDashboard.tsx`

**Checkpoint**: 动态展示组件可用

---

## Phase 7: User Story 5 - 生成 AI 简报 (Priority: P2)

**Goal**: 用户可以点击按钮生成 AI 简报

**Independent Test**: 点击"生成简报"按钮后，AI 分析结果正确保存

### Implementation for User Story 5

- [ ] T040 [US5] 创建 AI 简报生成 Activity `src/workers/node/activities/ai-report.ts`
- [ ] T041 [US5] 创建 `generateReportWorkflow` Workflow `src/temporal/workflows.ts`
- [ ] T042 [US5] 实现 `generateReport` Mutation `src/server/api/routers/activity.ts`
- [ ] T043 [US5] 创建 GenerateReportButton 组件 `src/components/activity/GenerateReportButton.tsx`
- [ ] T044 [US5] 集成报告生成到 RepoActivityCard `src/components/activity/RepoActivityCard.tsx`

**Checkpoint**: AI 简报生成功能可用

---

## Phase 8: User Story 6 - 首页改造 (Priority: P2)

**Goal**: 登录用户看到动态列表，未登录用户看到营销页

**Independent Test**: 登录/未登录状态下首页显示不同内容

### Implementation for User Story 6

- [ ] T045 [P] [US6] 创建 DateRangeFilter 组件 `src/components/activity/DateRangeFilter.tsx`
- [ ] T046 [P] [US6] 创建 PresetDateFilter 组件 `src/components/activity/PresetDateFilter.tsx`
- [ ] T047 [P] [US6] 创建 TimelineView 组件 `src/components/activity/TimelineView.tsx`
- [ ] T048 [P] [US6] 创建 FilterModeTabs 组件 `src/components/activity/FilterModeTabs.tsx`
- [ ] T049 [US6] 创建登录用户首页内容 `src/components/home/LoggedInHome.tsx`
- [ ] T050 [US6] 创建未登录用户首页内容 `src/components/home/PublicHome.tsx`
- [ ] T051 [US6] 改造首页路由添加登录状态判断 `src/app/page.tsx`

**Checkpoint**: 首页改造完成

---

## Phase 9: User Story 7 - 定期数据清理 (Priority: P3)

**Goal**: 自动清理过期数据，避免数据库膨胀

**Independent Test**: 清理 Workflow 正确删除过期数据

### Implementation for User Story 7

- [ ] T052 [US7] 创建数据清理 Activity `src/workers/node/activities/cleanup.ts` (分批删除)
- [ ] T053 [US7] 创建 `cleanupActivityDataWorkflow` Workflow `src/temporal/workflows.ts`
- [ ] T054 [US7] 添加清理任务 Schedule 配置 `src/temporal/schedules.ts`
- [ ] T055 [US7] 添加软删除支持到查询 `src/server/api/routers/activity.ts`

**Checkpoint**: 自动清理任务配置完成

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: 跨用户故事的优化和完善

- [ ] T056 [P] 添加虚拟列表优化到 ActivityDashboard `src/components/activity/ActivityDashboard.tsx`
- [ ] T057 [P] 添加 Skeleton 加载状态到所有组件
- [ ] T058 [P] 添加多 Tab 同步 (BroadcastChannel) `src/hooks/useBroadcastChannel.ts`
- [ ] T059 代码清理和重构
- [ ] T060 性能测试和优化
- [ ] T061 安全审计验证

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1 (Setup) ─────────────────────────────────────────────────────────────┐
                                                                              │
Phase 2 (Foundational) ◄─────────────────────────────────────────────────────┘
    │
    ├──► Phase 3 (US1: 数据模型) ◄────────────────────────────────────────┐
    │        │                                                              │
    │        ▼                                                              │
    ├──► Phase 4 (US2: 查询动态) ◄────────────────────────────────────────┤
    │        │                                                              │
    │        ▼                                                              │
    ├──► Phase 5 (US3: 获取缺失) ◄────────────────────────────────────────┤
    │        │                                                              │
    │        ▼                                                              │
    ├──► Phase 6 (US4: 展示动态) ◄── 依赖 US2, US3                        │
    │        │                                                              │
    │        ▼                                                              │
    ├──► Phase 7 (US5: AI 简报) ◄── 依赖 US4                              │
    │        │                                                              │
    │        ▼                                                              │
    ├──► Phase 8 (US6: 首页改造) ◄── 依赖 US4                             │
    │        │                                                              │
    │        ▼                                                              │
    └──► Phase 9 (US7: 数据清理) ◄── 独立，可与 US4-6 并行                │
                                                                              │
Phase 10 (Polish) ◄───────────────────────────────────────────────────────────┘
```

### User Story Dependencies

| 用户故事 | 依赖 | 可并行 |
|----------|------|--------|
| US1 | Foundational (Phase 2) | ✓ |
| US2 | US1 | ✓ |
| US3 | US2 | ✓ |
| US4 | US2, US3 | - |
| US5 | US4 | - |
| US6 | US4 | 可与 US5 并行 |
| US7 | Foundational | 可与 US4-6 并行 |

### Parallel Opportunities

**Phase 2 (Foundational)**:
```
T010, T011, T012, T013, T014 可并行执行（不同文件）
```

**Phase 6 (US4)**:
```
T033, T034, T035, T036, T037 可并行执行（独立组件）
```

**Phase 8 (US6)**:
```
T045, T046, T047, T048 可并行执行（独立组件）
```

---

## Implementation Strategy

### MVP First (User Story 1-3)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL)
3. Complete Phase 3: US1 - 数据模型
4. Complete Phase 4: US2 - 查询动态
5. Complete Phase 5: US3 - 获取缺失
6. **STOP and VALIDATE**: API 层功能完整

### Incremental Delivery

1. Setup + Foundational → 基础设施就绪
2. US1 + US2 + US3 → API 层 MVP
3. US4 → 前端展示 → Deploy/Demo
4. US5 → AI 简报 → Deploy/Demo
5. US6 → 首页改造 → Deploy/Demo
6. US7 → 自动清理 → Production Ready

---

## Summary

| 统计项 | 数量 |
|--------|------|
| 总任务数 | 61 |
| Phase 1 (Setup) | 3 |
| Phase 2 (Foundational) | 14 |
| US1 (数据模型) | 4 |
| US2 (查询动态) | 6 |
| US3 (获取缺失) | 5 |
| US4 (展示动态) | 7 |
| US5 (AI 简报) | 5 |
| US6 (首页改造) | 7 |
| US7 (数据清理) | 4 |
| Phase 10 (Polish) | 6 |
| 可并行任务 | 25 |

**MVP 范围**: Phase 1-5 (US1-US3)，共 32 个任务
**建议工时**: 11-13 天（参考设计文档）
