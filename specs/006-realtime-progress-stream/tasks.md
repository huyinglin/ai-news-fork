# Tasks: 实时进度流 (Realtime Progress Stream)

**Input**: Design documents from `/specs/006-realtime-progress-stream/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Based on plan.md, this is a T3 Stack web application:
- Backend: `src/server/`, `src/workers/`, `src/temporal/`, `src/lib/`
- Frontend: `src/app/`, `src/components/`
- Database: `prisma/schema.prisma`
- Tests: `e2e/` (E2E tests already exist)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Database schema and type definitions foundation

- [x] T001 Add HNProgressEventType and HNProgressStepStatus enums to prisma/schema.prisma
- [x] T002 Add HNProgressEvent model to prisma/schema.prisma (per data-model.md)
- [x] T003 Add progressEvents relation to HNFetchJob model in prisma/schema.prisma
- [x] T004 Add hnProgressEvents relation to User model in prisma/schema.prisma
- [x] T005 Run `npx prisma migrate dev --name add_hn_progress_events` to apply schema changes
- [x] T006 [P] Add progress event TypeScript types to src/temporal/interfaces/hackerNews.ts (per data-model.md section 2)
- [x] T007 [P] Add progress event Zod schemas to src/server/api/schemas/hackerNews.ts (per data-model.md section 3)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### Redis Pub/Sub Infrastructure

- [x] T008 Create src/lib/progress-pubsub.ts with getRedisPublisher() and getRedisSubscriber() functions (separate connections per research.md)
- [x] T009 Implement publishToChannel(channel, message) in src/lib/progress-pubsub.ts
- [x] T010 Implement subscribeToChannel(channel, signal) async generator in src/lib/progress-pubsub.ts
- [x] T011 Add graceful degradation: pollFromDatabase() fallback in src/lib/progress-pubsub.ts (FR-011)

### Progress Publisher Activity

- [x] T012 Create src/workers/node/activities/progress.ts with publishProgress() Activity function (per redis-pubsub.md section 5)
- [x] T013 Register publishProgress activity in src/workers/node/activities/index.ts
- [x] T014 Add HNProgressActivities type to src/temporal/interfaces/hackerNews.ts

### tRPC SSE Configuration

- [x] T015 Configure tRPC SSE options (ping, maxDuration) in src/server/api/trpc.ts (per trpc-api.md section 4)
- [x] T016 Configure splitLink with httpSubscriptionLink in src/trpc/react.tsx (per trpc-api.md section 4)

**Checkpoint**: Foundation ready - Redis Pub/Sub, Activity, and tRPC SSE configured

---

## Phase 3: User Story 1 - 实时查看抓取进度 (Priority: P1) 🎯 MVP

**Goal**: 用户点击"开始抓取"后能实时看到每个步骤的进度

**Independent Test**: 触发抓取任务，观察 UI 是否实时显示每个步骤 (见 e2e/realtime-progress.spec.ts)

### Backend Implementation

- [x] T017 [US1] Modify hnFetchWorkflow in src/temporal/workflows.ts to call publishProgress at each step (STARTED, FETCHING_IDS, FETCHING_DETAILS, FETCHING_CONTENT, GENERATING_SUMMARY, RANKING, SAVING, COMPLETED)
- [ ] T018 [US1] Update fetchTopStoryIds in src/workers/node/activities/hackerNews.ts to publish FETCHING_IDS progress
- [ ] T019 [US1] Update fetchStoryDetails in src/workers/node/activities/hackerNews.ts to publish FETCHING_DETAILS progress
- [ ] T020 [US1] Update fetchArticleContents in src/workers/node/activities/hackerNews.ts to publish FETCHING_CONTENT progress for each URL (with detail)
- [ ] T021 [US1] Update generateSummaries in src/workers/node/activities/hackerNews.ts to publish GENERATING_SUMMARY progress
- [ ] T022 [US1] Update rankStoriesByRelevance in src/workers/node/activities/hackerNews.ts to publish RANKING progress
- [ ] T023 [US1] Update saveStories in src/workers/node/activities/hackerNews.ts to publish SAVING progress

### tRPC Subscription Endpoint

- [x] T024 [US1] Add subscribeProgress subscription endpoint to src/server/api/routers/hackerNews.ts (per trpc-api.md section 1)
- [x] T025 [US1] Implement user isolation check in subscribeProgress (job must belong to current user) (FR-004)
- [x] T026 [US1] Use tracked() helper for automatic reconnection support (per trpc-api.md)

### tRPC Query Endpoint

- [x] T027 [US1] Modify triggerFetch mutation in src/server/api/routers/hackerNews.ts to return jobId (per trpc-api.md section 3)

### Frontend Progress Panel

- [x] T028 [US1] Create src/components/hacker-news/ProgressPanel.tsx with step list UI (per spec.md UI design)
- [x] T029 [US1] Implement useSubscription hook in ProgressPanel.tsx to subscribe to progress events
- [x] T030 [US1] Add progress stats display (耗时, 成功, 失败, 跳过) to ProgressPanel.tsx (FR-009)
- [x] T031 [US1] Add cancel button with cancelJob mutation integration to ProgressPanel.tsx
- [x] T032 [US1] Integrate ProgressPanel into PageHeader.tsx (show when job is running)
- [x] T033 [US1] Update FetchButton to call onJobStarted callback after job starts

**Checkpoint**: User Story 1 complete - users can see real-time progress of fetch tasks (SC-001, SC-002, SC-003)

---

## Phase 4: User Story 2 - 查看详细步骤日志 (Priority: P2)

**Goal**: 用户可以展开/收起查看每个 URL 的抓取状态详情

**Independent Test**: 点击展开详情按钮，查看是否显示每个 URL 的成功/失败状态

### Frontend Detail Log Implementation

- [x] T034 [US2] Add expandable detail section to ProgressPanel.tsx (展开/收起 button)
- [x] T035 [US2] Create ProgressDetailList sub-component showing URL status list (success=green, failed=red)
- [x] T036 [US2] Implement real-time detail list updates as new FETCHING_CONTENT events arrive (FR-008)
- [x] T037 [US2] Add duration display for each URL item in detail list

**Checkpoint**: User Story 2 complete - users can view detailed progress logs

---

## Phase 5: User Story 3 - 查看历史任务进度 (Priority: P3)

**Goal**: 页面刷新后能自动重连并恢复查看进行中任务的进度

**Independent Test**: 在抓取进行中刷新页面，观察是否自动恢复进度显示 (SC-004)

### Backend: History & Active Job Queries

- [x] T038 [US3] Add getProgressHistory query endpoint to src/server/api/routers/hackerNews.ts (per trpc-api.md section 2)
- [x] T039 [US3] Add getActiveJob query endpoint to src/server/api/routers/hackerNews.ts (per trpc-api.md section 2)

### Frontend: Auto-Reconnection

- [x] T040 [US3] Call getActiveJob on page load in PageHeader.tsx
- [x] T041 [US3] If active job exists, call getProgressHistory to load historical events into ProgressPanel
- [x] T042 [US3] Automatically subscribe to progress stream for active job (with lastEventId for continuation) (FR-010)
- [x] T043 [US3] Add connection status indicator to ProgressPanel (connected/reconnecting)

**Checkpoint**: User Story 3 complete - users can refresh page and continue viewing progress

---

## Phase 6: Edge Cases & Error Handling

**Purpose**: Handle edge cases defined in spec.md

- [x] T044 [P] Add CANCELLED event handling in ProgressPanel.tsx (show "已取消" status)
- [x] T045 [P] Add FAILED event handling in ProgressPanel.tsx (show error message)
- [x] T046 [P] Implement network disconnection handling with auto-reconnect in ProgressPanel.tsx (edge case: 网络断开)
- [x] T047 Add timeout warning display when task exceeds 15 minutes (edge case: 任务超时)
- [x] T048 Publish CANCELLED event when cancelJob is called in src/server/api/routers/hackerNews.ts

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [x] T049 [P] Add loading states and skeleton UI to ProgressPanel.tsx
- [x] T050 [P] Add accessibility attributes (aria-live, role) to ProgressPanel.tsx
- [ ] T051 Run existing E2E tests: `npx playwright test e2e/realtime-progress.spec.ts` (requires full stack: dev server, DB, Redis, Temporal)
- [ ] T052 Verify performance: progress event delay <500ms (SC-001)
- [ ] T053 Verify performance: task start feedback <1s (SC-002)
- [ ] T054 Verify performance: page refresh recovery <2s (SC-004)
- [ ] T055 Run quickstart.md validation steps

**Note**: T051-T055 require full application stack to be running. E2E test data-testid attributes have been added to ProgressPanel.tsx and FetchButton.tsx components.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3-5)**: All depend on Foundational phase completion
  - User stories can proceed in priority order (P1 → P2 → P3)
- **Edge Cases (Phase 6)**: Can start after User Story 1 is complete
- **Polish (Phase 7)**: Depends on all user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 2 (P2)**: Can start after Foundational (Phase 2) - Extends US1 frontend component but independently testable
- **User Story 3 (P3)**: Can start after Foundational (Phase 2) - Requires US1 subscription endpoint

### Within Each Phase

- Prisma schema changes MUST be applied before TypeScript types
- Backend implementation MUST complete before corresponding frontend
- tRPC endpoints MUST exist before frontend can consume them
- Progress publisher MUST be working before workflow integration

### Parallel Opportunities

**Phase 1 (Setup)**:
```
T001, T002, T003, T004 → T005 (sequential: schema then migrate)
T006, T007 → can run in parallel after T005
```

**Phase 2 (Foundational)**:
```
T008 → T009, T010, T011 (sequential within pubsub module)
T012 → T013, T014 (sequential within activity)
T015, T016 → can run in parallel (different files)
```

**Phase 3 (User Story 1)**:
```
T017-T023 → can run in parallel (different activity files)
T024-T026 → sequential (single router file)
T028-T033 → mostly sequential (single component, then integration)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (database schema, types)
2. Complete Phase 2: Foundational (Redis Pub/Sub, Activity, tRPC SSE)
3. Complete Phase 3: User Story 1 (real-time progress display)
4. **STOP and VALIDATE**: Run E2E tests for US1 scenarios
5. Deploy/demo if ready - core value delivered!

### Incremental Delivery

1. Setup + Foundational → Foundation ready
2. Add User Story 1 → Test independently → **MVP delivered!** (SC-001, SC-002, SC-003)
3. Add User Story 2 → Test independently → Detailed logs available
4. Add User Story 3 → Test independently → Reconnection support (SC-004)
5. Add Edge Cases → Robust error handling
6. Polish → Production ready (SC-005)

---

## Notes

- E2E tests already exist at `e2e/realtime-progress.spec.ts`
- Redis is already configured in the project (`src/lib/redis.ts`)
- HN fetch workflow already exists at `src/temporal/workflows.ts`
- tRPC router already exists at `src/server/api/routers/hackerNews.ts`
- Avoid: modifying same file in parallel, skipping schema migration
- Commit after each task or logical group
