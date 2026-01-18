# Tasks: GitHub Sentinel MVP

**Input**: Design documents from `/specs/001-github-sentinel-mvp/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [X] T001 Verify T3 Stack project structure per plan.md (Next.js 14+, tRPC, Prisma)
- [X] T002 [P] Install core dependencies: `@temporalio/client`, `@temporalio/worker`, `@octokit/rest`, `nodemailer`, `bcryptjs`
- [X] T003 [P] Configure environment variables in `.env.example` per quickstart.md
- [X] T004 [P] Setup Docker Compose for PostgreSQL and Temporal Server in `docker-compose.yml`
- [X] T005 [P] Configure ESLint and Prettier for TypeScript/React code formatting

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**CRITICAL**: No user story work can begin until this phase is complete

### Database Schema

- [X] T006 Create Prisma schema with User, Subscription, RepositoryUpdate, Report, Notification models in `prisma/schema.prisma`
- [X] T007 Define enums: NotifyPreference, UpdateCycle, SubscriptionStatus, NotificationType, NotificationStatus in `prisma/schema.prisma`
- [X] T008 Run `npx prisma db push` and generate Prisma Client

### Authentication Infrastructure

- [X] T009 [P] Configure NextAuth.js with Credentials Provider in `src/server/auth/index.ts`
- [X] T010 [P] Implement password hashing with bcryptjs (cost factor: 12) in `src/server/auth/password.ts`
- [X] T011 Create auth tRPC router with register, login, logout, me, updateProfile in `src/server/api/routers/auth.ts`
- [X] T012 [P] Create login page in `src/app/(auth)/login/page.tsx`
- [X] T013 [P] Create register page in `src/app/(auth)/register/page.tsx`

### Temporal Infrastructure

- [X] T014 Create shared type definitions in `src/temporal/interfaces.ts` (CommitData, IssueData, PullRequestData, FetchOutput, AnalyzeInput, AnalyzeOutput)
- [X] T015 Create Temporal Client singleton in `src/server/temporal-client.ts`
- [X] T016 [P] Setup Node.js Worker entry point in `src/workers/node/worker.ts`
- [X] T017 [P] Setup Python Worker entry point in `src/workers/python/worker.py`
- [X] T018 [P] Create Python requirements.txt with `temporalio`, `dashscope` dependencies

### Environment Validation

- [X] T019 Create Zod environment schema validation in `src/env.js` (DATABASE_URL, NEXTAUTH_SECRET, GITHUB_TOKEN, DASHSCOPE_API_KEY, TEMPORAL_ADDRESS, SMTP_*)

### Base UI Components

- [X] T020 [P] Setup shadcn/ui components (Button, Card, Input, Form) in `src/components/ui/`
- [X] T021 [P] Create main layout with navigation in `src/components/layout/MainLayout.tsx`
- [X] T022 [P] Create dashboard layout in `src/app/dashboard/layout.tsx`

**Checkpoint**: Foundation ready - user story implementation can now begin ✅

---

## Phase 2.5: Risk Mitigation (P0/P1)

**Purpose**: Address critical risks identified in specification analysis before user story implementation

**Risk Reference**: See `specs/001-github-sentinel-mvp/risk-analysis.md` for full details

### R1. GitHub API 配额瓶颈 (P0 - 必须解决)

**Problem**: 单一 GitHub Token 5000次/小时配额，用户规模扩大时触发 Rate Limit

- [X] T023 [P] Add Redis to Docker Compose for caching in `docker-compose.yml`
- [X] T024 [P] Install Redis dependencies: `ioredis` in package.json
- [X] T025 Create GitHub Token Pool Manager in `src/workers/node/activities/github-token-pool.ts`
- [X] T026 Create GitHub Request Cache layer in `src/workers/node/activities/github-cache.ts`
- [X] T027 Integrate Token Pool with Octokit client in `src/workers/node/activities/github.ts`
- [X] T028 Add multi-token environment config: `GITHUB_TOKENS`, `REDIS_URL` in `src/env.js`

### R2. AI 服务单点依赖 (P1 - 应当解决)

**Problem**: 完全依赖阿里云百炼，服务故障导致报告生成不可用

- [X] T029 [P] Create AI Provider abstract interface in `src/workers/python/activities/ai_providers/__init__.py`
- [X] T030 [P] Implement Qwen Provider (primary) in `src/workers/python/activities/ai_providers/qwen.py`
- [X] T031 [P] Implement OpenAI Provider (fallback) in `src/workers/python/activities/ai_providers/openai.py`
- [X] T032 [P] Implement Template Fallback (degraded) in `src/workers/python/activities/ai_providers/template.py`
- [X] T033 Create AI Service Facade with fallback chain in `src/workers/python/activities/ai_facade.py`
- [X] T034 Update `analyze_repo_data` activity to use AI Facade in `src/workers/python/activities/analyzer.py`
- [X] T035 Add OpenAI fallback config: `OPENAI_API_KEY` in `src/env.js` and Python env

### R3. 定时任务并发压力 (P1 - 应当解决)

**Problem**: 所有每日订阅 02:00 同时触发，导致系统瞬时负载过高

- [X] T036 Update `processDailyUpdates` workflow with jitter and concurrency control in `src/temporal/workflows.ts`
- [X] T037 Update `processWeeklyUpdates` workflow with jitter and concurrency control in `src/temporal/workflows.ts`
- [X] T038 Configure Temporal Schedule with 1-hour jitter in `src/temporal/schedules.ts`

**Checkpoint**: Risk mitigation complete - system resilience improved ✅

---

## Phase 3: User Story 1 - 订阅 GitHub 仓库 (Priority: P1)

**Goal**: Allow users to subscribe to GitHub repositories and manage their subscription list

**Independent Test**: User can add, view, and delete repository subscriptions

### tRPC Router

- [X] T039 [US1] Create subscription tRPC router in `src/server/api/routers/subscription.ts`
- [X] T040 [US1] Implement `subscription.list` query with cursor pagination in `src/server/api/routers/subscription.ts`
- [X] T041 [US1] Implement `subscription.create` mutation with GitHub URL validation in `src/server/api/routers/subscription.ts`
- [X] T042 [US1] Implement `subscription.update` mutation for cycle/status changes in `src/server/api/routers/subscription.ts`
- [X] T043 [US1] Implement `subscription.delete` mutation in `src/server/api/routers/subscription.ts`

### GitHub API Integration

- [X] T044 [P] [US1] Create Octokit client with retry/throttling in `src/workers/node/activities/github.ts`
- [X] T045 [US1] Implement `validateRepository` activity to check repo existence in `src/workers/node/activities/github.ts`

### UI Components

- [X] T046 [P] [US1] Create SubscriptionCard component in `src/components/subscription/SubscriptionCard.tsx`
- [X] T047 [P] [US1] Create AddSubscriptionForm component in `src/components/subscription/AddSubscriptionForm.tsx`
- [X] T048 [P] [US1] Create SubscriptionList component in `src/components/subscription/SubscriptionList.tsx`

### Pages

- [X] T049 [US1] Create subscriptions list page in `src/app/subscriptions/page.tsx`
- [X] T050 [US1] Create add subscription page in `src/app/subscriptions/new/page.tsx`

**Checkpoint**: User Story 1 complete - users can manage GitHub repository subscriptions ✅

---

## Phase 4: User Story 2 - 自动获取仓库更新 (Priority: P1)

**Goal**: Automatically fetch repository updates (commits, issues, PRs) on schedule or manually

**Independent Test**: User can trigger update and see fetched data with progress indicator

### Temporal Workflow

- [X] T051 [US2] Define `githubSentinelWorkflow` in `src/temporal/workflows.ts`
- [X] T052 [US2] Define `processDailyUpdates` batch workflow in `src/temporal/workflows.ts`
- [X] T053 [US2] Define `processWeeklyUpdates` batch workflow in `src/temporal/workflows.ts`

### Node.js Activities

- [X] T054 [US2] Implement `fetchGitHubUpdates` activity (commits, issues, PRs) in `src/workers/node/activities/github.ts`
- [X] T055 [P] [US2] Implement `getDailySubscriptions` activity in `src/workers/node/activities/database.ts`
- [X] T056 [P] [US2] Implement `getWeeklySubscriptions` activity in `src/workers/node/activities/database.ts`
- [X] T057 [US2] Implement `saveRepositoryUpdate` activity in `src/workers/node/activities/database.ts`
- [X] T058 [US2] Implement `updateSubscriptionStatus` activity in `src/workers/node/activities/database.ts`

### tRPC Endpoints

- [X] T059 [US2] Implement `subscription.triggerUpdate` mutation in `src/server/api/routers/subscription.ts`
- [X] T060 [US2] Implement `subscription.getStatus` query in `src/server/api/routers/subscription.ts`

### Temporal Schedules

- [X] T061 [US2] Setup daily schedule (02:00) in `src/temporal/schedules.ts`
- [X] T062 [US2] Setup weekly schedule (Monday 02:00) in `src/temporal/schedules.ts`

### UI Updates

- [X] T063 [P] [US2] Add "Update Now" button to SubscriptionCard in `src/components/subscription/SubscriptionCard.tsx`
- [X] T064 [P] [US2] Add progress indicator component in `src/components/subscription/UpdateProgress.tsx`

**Checkpoint**: User Story 2 complete - system can fetch repository updates automatically and manually ✅

---

## Phase 5: User Story 3 - 生成 AI 分析报告 (Priority: P2)

**Goal**: Generate AI-powered analysis reports from repository updates using Alibaba Cloud Bailian

**Independent Test**: After fetching updates, system generates readable Markdown report

### Python AI Activity

- [X] T065 [US3] Implement `analyze_repo_data` activity with qwen-max in `src/workers/python/activities/analyzer.py`
- [X] T066 [US3] Create prompt template for repository analysis in `src/workers/python/activities/prompts.py`
- [X] T067 [US3] Register Python activities in worker in `src/workers/python/activities/__init__.py`

### Node.js Activities

- [X] T068 [US3] Implement `saveReport` activity in `src/workers/node/activities/database.ts`

### Workflow Integration

- [X] T069 [US3] Add Python activity call to `githubSentinelWorkflow` in `src/temporal/workflows.ts`

### tRPC Router

- [X] T070 [US3] Create report tRPC router in `src/server/api/routers/report.ts`
- [X] T071 [US3] Implement `report.generate` mutation in `src/server/api/routers/report.ts`

**Checkpoint**: User Story 3 complete - AI reports are generated from repository updates ✅

---

## Phase 6: User Story 4 - 查看历史报告 (Priority: P2)

**Goal**: Allow users to view and browse historical reports

**Independent Test**: User can access report list and view individual report details

### tRPC Endpoints

- [X] T072 [US4] Implement `report.list` query with cursor pagination in `src/server/api/routers/report.ts`
- [X] T073 [US4] Implement `report.getById` query in `src/server/api/routers/report.ts`

### UI Components

- [X] T074 [P] [US4] Create ReportCard component in `src/components/report/ReportCard.tsx`
- [X] T075 [P] [US4] Create ReportList component in `src/components/report/ReportList.tsx`
- [X] T076 [P] [US4] Create ReportDetail component with Markdown rendering in `src/components/report/ReportDetail.tsx`

### Pages

- [X] T077 [US4] Create reports list page in `src/app/reports/page.tsx`
- [X] T078 [US4] Create report detail page in `src/app/reports/[id]/page.tsx`

### Report Cleanup

- [X] T079 [US4] Define `cleanupReports` workflow in `src/temporal/workflows.ts`
- [X] T080 [P] [US4] Implement `softDeleteExpiredReports` activity in `src/workers/node/activities/database.ts`
- [X] T081 [P] [US4] Implement `hardDeleteOldReports` activity in `src/workers/node/activities/database.ts`
- [X] T082 [US4] Setup cleanup schedule (03:00 daily) in `src/temporal/schedules.ts`

**Checkpoint**: User Story 4 complete - users can browse and view historical reports ✅

---

## Phase 7: User Story 5 - 设置更新周期 (Priority: P3)

**Goal**: Allow users to configure update frequency (daily/weekly) per subscription

**Independent Test**: User can change subscription cycle and see updates follow new schedule

### UI Updates

- [X] T083 [US5] Add cycle selector to AddSubscriptionForm in `src/components/subscription/AddSubscriptionForm.tsx`
- [X] T084 [US5] Add cycle editor to SubscriptionCard in `src/components/subscription/SubscriptionCard.tsx`
- [X] T085 [P] [US5] Create CycleSelector component in `src/components/subscription/CycleSelector.tsx`

**Checkpoint**: User Story 5 complete - users can customize update frequency ✅

---

## Phase 8: User Story 6 - 搜索 GitHub 项目 (Priority: P3)

**Goal**: Allow users to search GitHub repositories and subscribe directly from search results

**Independent Test**: User can search for repos and subscribe from results

### tRPC Router

- [X] T086 [US6] Create search tRPC router in `src/server/api/routers/search.ts`
- [X] T087 [US6] Implement `search.repositories` query with GitHub Search API in `src/server/api/routers/search.ts`

### GitHub Activity

- [X] T088 [US6] Implement `searchRepositories` activity in `src/workers/node/activities/github.ts`

### UI Components

- [X] T089 [P] [US6] Create SearchBar component in `src/components/search/SearchBar.tsx`
- [X] T090 [P] [US6] Create SearchResultCard component in `src/components/search/SearchResultCard.tsx`
- [X] T091 [P] [US6] Create SearchResults component in `src/components/search/SearchResults.tsx`

### Pages

- [X] T092 [US6] Create search page in `src/app/search/page.tsx`

**Checkpoint**: User Story 6 complete - users can search and subscribe to repos ✅

---

## Phase 9: Notification System (Cross-Cutting)

**Purpose**: Implement site and email notifications for all report generation

### tRPC Router

- [X] T093 Create notification tRPC router in `src/server/api/routers/notification.ts`
- [X] T094 Implement `notification.list` query in `src/server/api/routers/notification.ts`
- [X] T095 [P] Implement `notification.markAsRead` mutation in `src/server/api/routers/notification.ts`
- [X] T096 [P] Implement `notification.markAllAsRead` mutation in `src/server/api/routers/notification.ts`

### Node.js Activities

- [X] T097 Implement `sendNotifications` activity in `src/workers/node/activities/notification.ts`
- [X] T098 [P] Implement `sendEmail` activity with Nodemailer in `src/workers/node/activities/email.ts`
- [X] T099 [P] Implement `createSiteNotification` activity in `src/workers/node/activities/notification.ts`

### Workflow Integration

- [X] T100 Add notification step to `githubSentinelWorkflow` in `src/temporal/workflows.ts`

### UI Components

- [X] T101 [P] Create NotificationBell component in `src/components/layout/NotificationBell.tsx`
- [X] T102 [P] Create NotificationList component in `src/components/notification/NotificationList.tsx`

### User Settings

- [X] T103 Create settings page with notification preferences in `src/app/settings/page.tsx`

**Checkpoint**: Notification system complete - users receive site and email notifications ✅

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [X] T104 [P] Add loading states to all async operations in `src/components/ui/spinner.tsx`
- [X] T105 [P] Add error boundary components in `src/components/ErrorBoundary.tsx`
- [X] T106 [P] Add toast notifications for user feedback in `src/components/ui/toast.tsx`
- [X] T107 Configure Temporal UI access for debugging in `temporal-config/development.yaml`
- [X] T108 [P] Add structured logging across all activities in `src/lib/logger.ts`
- [X] T109 Run quickstart.md validation - verified complete setup flow
- [X] T110 [P] Security hardening: input sanitization, rate limiting in `src/lib/security.ts`
- [X] T111 [P] Performance optimization: query optimization, caching in `src/lib/performance.ts`

**Checkpoint**: Phase 10 complete - production-ready polish applied ✅

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **Risk Mitigation (Phase 2.5)**: Depends on Phase 2 completion - enhances system resilience
  - R1 (GitHub API) tasks can run in parallel
  - R2 (AI Fallback) tasks can run in parallel
  - R3 (Concurrency) depends on T051-T053 workflow definitions
- **User Stories (Phase 3-8)**: All depend on Foundational phase completion
  - US1 & US2 are P1 - highest priority, can run in parallel after Foundation
  - US3 & US4 are P2 - depend on US2 (need updates to generate reports)
  - US5 & US6 are P3 - can run in parallel after Foundation
- **Notification (Phase 9)**: Depends on US3 (needs reports to notify about)
- **Polish (Phase 10)**: Depends on all desired user stories being complete

### User Story Dependencies

| Story | Priority | Dependencies | Can Start After |
|-------|----------|--------------|-----------------|
| US1 - 订阅管理 | P1 | None | Phase 2 |
| US2 - 自动更新 | P1 | US1 (subscriptions exist) | Phase 2 |
| US3 - AI报告 | P2 | US2 (updates exist) | US2 complete |
| US4 - 历史报告 | P2 | US3 (reports exist) | US3 complete |
| US5 - 更新周期 | P3 | US1 (subscriptions exist) | Phase 2 |
| US6 - 搜索项目 | P3 | US1 (subscribe flow exists) | Phase 2 |

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel
- All Foundational tasks marked [P] can run in parallel
- US1, US5, US6 can start in parallel after Foundation
- US2 can start after US1 begins (needs subscription model)
- US3 & US4 are sequential (need US2 data)

---

## Implementation Strategy

### MVP First (US1 + US2 + US3)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL)
3. Complete Phase 2.5: Risk Mitigation (P0/P1 risks)
4. Complete Phase 3: US1 - 订阅管理
5. Complete Phase 4: US2 - 自动更新
6. Complete Phase 5: US3 - AI报告
7. **STOP and VALIDATE**: Test complete flow end-to-end
8. Deploy MVP

### Full Feature Delivery

1. MVP (above)
2. Add Phase 6: US4 - 历史报告
3. Add Phase 7: US5 - 更新周期
4. Add Phase 8: US6 - 搜索项目
5. Add Phase 9: Notification System
6. Add Phase 10: Polish

---

## Task Summary

| Phase | Task Count | Description |
|-------|------------|-------------|
| Phase 1 | 5 | Setup |
| Phase 2 | 17 | Foundational |
| Phase 2.5 | 16 | Risk Mitigation (P0/P1) |
| Phase 3 | 12 | US1 - 订阅管理 |
| Phase 4 | 14 | US2 - 自动更新 |
| Phase 5 | 7 | US3 - AI报告 |
| Phase 6 | 11 | US4 - 历史报告 |
| Phase 7 | 3 | US5 - 更新周期 |
| Phase 8 | 7 | US6 - 搜索项目 |
| Phase 9 | 11 | Notification |
| Phase 10 | 8 | Polish |
| **Total** | **111** | |

---

## Notes

- [P] tasks = different files, no dependencies, can run in parallel
- [US#] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
