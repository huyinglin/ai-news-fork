# Implementation Plan: GitHub Sentinel MVP

**Date**: 2026-01-03
**Feature**: 001-github-sentinel-mvp
**Source**: tasks.md, contracts/, data-model.md

---

## Parallel Work Streams

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              PHASE 1: SETUP (Day 1)                             │
│  T001-T005 can all run in parallel - no dependencies                            │
└─────────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                         PHASE 2: FOUNDATIONAL (Day 2-4)                          │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │     DB      │  │    Auth     │  │  Temporal   │  │     UI      │             │
│  │  T006-T008  │  │  T009-T013  │  │  T014-T018  │  │  T020-T022  │             │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘             │
│         │                │                │                │                     │
│         └────────────────┴────────────────┴────────────────┘                     │
│                                    │                                             │
│                              T019 (env.js)                                       │
└─────────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                     PHASE 2.5: RISK MITIGATION (Day 5-6)                         │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────┐      │
│  │  R1: GitHub Cache   │  │  R2: AI Fallback    │  │  R3: Concurrency    │      │
│  │  Node.js Worker     │  │  Python Worker      │  │  Temporal Config    │      │
│  │  T023-T028          │  │  T029-T035          │  │  T036-T038          │      │
│  └─────────────────────┘  └─────────────────────┘  └─────────────────────┘      │
│         [P]                       [P]                   [Depends T051-T053]      │
└─────────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                      USER STORY IMPLEMENTATION (Day 7-14)                        │
│                                                                                  │
│  ┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐         │
│  │    US1 订阅管理   │────▶│    US2 自动更新   │────▶│    US3 AI报告    │         │
│  │    Phase 3       │     │    Phase 4       │     │    Phase 5       │         │
│  │    T039-T050     │     │    T051-T064     │     │    T065-T071     │         │
│  └──────────────────┘     └──────────────────┘     └──────────────────┘         │
│                                                                                  │
│  ┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐         │
│  │   US4 历史报告   │◀────│    US5 更新周期   │     │   US6 搜索项目    │         │
│  │    Phase 6       │     │    Phase 7       │     │    Phase 8       │         │
│  │    T072-T082     │     │    T083-T085     │     │    T086-T092     │         │
│  └──────────────────┘     └──────────────────┘     └──────────────────┘         │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## Work Stream Definitions

### Stream A: Database (DB)

**Owner**: Backend Developer
**Files**: `prisma/schema.prisma`
**Contract**: `data-model.md`

### Stream B: Backend API (Backend)

**Owner**: Backend Developer
**Files**: `src/server/api/routers/*.ts`, `src/server/auth/*.ts`
**Contract**: `contracts/trpc-routers.md`

### Stream C: Temporal Workers (Agent)

**Owner**: Full-stack / Backend Developer
**Files**: `src/temporal/*.ts`, `src/workers/node/*.ts`, `src/workers/python/*.py`
**Contract**: `contracts/temporal-workflows.md`

### Stream D: Frontend UI (Frontend)

**Owner**: Frontend Developer
**Files**: `src/app/**/*.tsx`, `src/components/**/*.tsx`
**Contract**: tRPC type inference from Backend

---

## Contract Alignment Points

| Sync Point | Contract File | Dependent Streams |
|------------|---------------|-------------------|
| Prisma Schema Ready | `data-model.md` | Backend, Agent |
| tRPC Router Types | `trpc-routers.md` | Frontend |
| Temporal Interfaces | `temporal-workflows.md` | Agent (Node + Python) |
| Shared JSON Types | `interfaces.ts` | Backend, Agent |

---

## Phase 1: Setup

### T001 - Verify T3 Stack project structure

| Item | Detail |
|------|--------|
| **Files** | Project root structure |
| **Change** | Verify Next.js 14+, tRPC, Prisma setup |
| **Test** | `pnpm build` succeeds |
| **Verify** | `pnpm dev` starts without errors |
| **Stream** | All |

### T002 - Install core dependencies [P]

| Item | Detail |
|------|--------|
| **Files** | `package.json` |
| **Change** | Add `@temporalio/client`, `@temporalio/worker`, `@octokit/rest`, `nodemailer`, `bcryptjs` |
| **Test** | `pnpm install` succeeds |
| **Verify** | Dependencies appear in `node_modules` |
| **Stream** | All |

### T003 - Configure environment variables [P]

| Item | Detail |
|------|--------|
| **Files** | `.env.example` |
| **Change** | Add DATABASE_URL, NEXTAUTH_SECRET, GITHUB_TOKEN, DASHSCOPE_API_KEY, TEMPORAL_ADDRESS, SMTP_* |
| **Test** | N/A (config file) |
| **Verify** | Copy to `.env`, app starts |
| **Stream** | All |

### T004 - Setup Docker Compose [P]

| Item | Detail |
|------|--------|
| **Files** | `docker-compose.yml` |
| **Change** | Add PostgreSQL (5432), Temporal Server (7233), Temporal UI (8233) |
| **Test** | `docker-compose up -d` succeeds |
| **Verify** | `docker-compose ps` shows all healthy |
| **Stream** | All |

### T005 - Configure ESLint and Prettier [P]

| Item | Detail |
|------|--------|
| **Files** | `.eslintrc.js`, `.prettierrc` |
| **Change** | Configure for TypeScript/React |
| **Test** | `pnpm lint` runs without errors |
| **Verify** | `pnpm format` formats code |
| **Stream** | All |

---

## Phase 2: Foundational

### Database Schema (T006-T008)

#### T006 - Create Prisma schema

| Item | Detail |
|------|--------|
| **Files** | `prisma/schema.prisma` |
| **Change** | Add User, Subscription, RepositoryUpdate, Report, Notification models per `data-model.md` |
| **Test** | `npx prisma validate` succeeds |
| **Verify** | Schema matches ERD in data-model.md |
| **Stream** | DB |
| **Contract** | `data-model.md` |

#### T007 - Define enums

| Item | Detail |
|------|--------|
| **Files** | `prisma/schema.prisma` |
| **Change** | Add NotifyPreference, UpdateCycle, SubscriptionStatus, NotificationType, NotificationStatus |
| **Test** | `npx prisma validate` succeeds |
| **Verify** | Enums match data-model.md definitions |
| **Stream** | DB |

#### T008 - Generate Prisma Client

| Item | Detail |
|------|--------|
| **Files** | `prisma/schema.prisma`, generated client |
| **Change** | Run `npx prisma db push` |
| **Test** | `npx prisma generate` succeeds |
| **Verify** | `npx prisma studio` shows tables |
| **Stream** | DB |

### Authentication Infrastructure (T009-T013)

#### T009 - Configure NextAuth.js [P]

| Item | Detail |
|------|--------|
| **Files** | `src/server/auth/index.ts` |
| **Change** | Setup Credentials Provider with Prisma adapter |
| **Test** | `tests/server/auth.test.ts` - session creation |
| **Verify** | NextAuth callbacks work |
| **Stream** | Backend |
| **Contract** | `trpc-routers.md` auth section |

#### T010 - Implement password hashing [P]

| Item | Detail |
|------|--------|
| **Files** | `src/server/auth/password.ts` |
| **Change** | bcryptjs hash/verify functions (cost factor: 12) |
| **Test** | `tests/server/password.test.ts` - hash/verify roundtrip |
| **Verify** | Hash format is bcrypt-compatible |
| **Stream** | Backend |

#### T011 - Create auth tRPC router

| Item | Detail |
|------|--------|
| **Files** | `src/server/api/routers/auth.ts` |
| **Change** | register, login, logout, me, updateProfile procedures |
| **Test** | `tests/server/routers/auth.test.ts` - all endpoints |
| **Verify** | Input validation matches `trpc-routers.md` |
| **Stream** | Backend |
| **Contract** | `trpc-routers.md` Auth Router |

#### T012 - Create login page [P]

| Item | Detail |
|------|--------|
| **Files** | `src/app/(auth)/login/page.tsx` |
| **Change** | Login form with email/password, tRPC mutation |
| **Test** | `tests/e2e/auth.spec.ts` - login flow |
| **Verify** | Form validation, error states |
| **Stream** | Frontend |
| **Depends** | T011 (tRPC types) |

#### T013 - Create register page [P]

| Item | Detail |
|------|--------|
| **Files** | `src/app/(auth)/register/page.tsx` |
| **Change** | Register form with email/password/confirm, tRPC mutation |
| **Test** | `tests/e2e/auth.spec.ts` - register flow |
| **Verify** | Password validation per contract |
| **Stream** | Frontend |
| **Depends** | T011 (tRPC types) |

### Temporal Infrastructure (T014-T018)

#### T014 - Create shared type definitions

| Item | Detail |
|------|--------|
| **Files** | `src/temporal/interfaces.ts` |
| **Change** | CommitData, IssueData, PullRequestData, FetchOutput, AnalyzeInput, AnalyzeOutput |
| **Test** | TypeScript compilation |
| **Verify** | Types match `temporal-workflows.md` |
| **Stream** | Agent |
| **Contract** | `temporal-workflows.md` Shared Types |

#### T015 - Create Temporal Client singleton

| Item | Detail |
|------|--------|
| **Files** | `src/server/temporal-client.ts` |
| **Change** | Connection to TEMPORAL_ADDRESS, lazy initialization |
| **Test** | `tests/server/temporal-client.test.ts` - connection |
| **Verify** | Client connects to Temporal server |
| **Stream** | Agent |

#### T016 - Setup Node.js Worker [P]

| Item | Detail |
|------|--------|
| **Files** | `src/workers/node/worker.ts` |
| **Change** | Worker registration, activity imports, task queue: node-queue |
| **Test** | Worker starts without errors |
| **Verify** | Worker appears in Temporal UI |
| **Stream** | Agent |

#### T017 - Setup Python Worker [P]

| Item | Detail |
|------|--------|
| **Files** | `src/workers/python/worker.py` |
| **Change** | Worker registration, activity imports, task queue: python-queue |
| **Test** | Worker starts without errors |
| **Verify** | Worker appears in Temporal UI |
| **Stream** | Agent |

#### T018 - Create Python requirements.txt [P]

| Item | Detail |
|------|--------|
| **Files** | `src/workers/python/requirements.txt` |
| **Change** | Add `temporalio`, `dashscope`, `openai`, `pydantic` |
| **Test** | `pip install -r requirements.txt` succeeds |
| **Verify** | Python worker imports work |
| **Stream** | Agent |

### Environment Validation (T019)

#### T019 - Create Zod environment schema

| Item | Detail |
|------|--------|
| **Files** | `src/env.js` |
| **Change** | Zod schema for DATABASE_URL, NEXTAUTH_SECRET, GITHUB_TOKEN, DASHSCOPE_API_KEY, TEMPORAL_ADDRESS, SMTP_* |
| **Test** | Missing env var throws at startup |
| **Verify** | Error messages are descriptive |
| **Stream** | All |

### Base UI Components (T020-T022)

#### T020 - Setup shadcn/ui components [P]

| Item | Detail |
|------|--------|
| **Files** | `src/components/ui/` (Button, Card, Input, Form) |
| **Change** | Run `npx shadcn-ui@latest add button card input form` |
| **Test** | Components render in Storybook/dev |
| **Verify** | Styling matches design system |
| **Stream** | Frontend |

#### T021 - Create main layout [P]

| Item | Detail |
|------|--------|
| **Files** | `src/components/layout/MainLayout.tsx` |
| **Change** | Navigation bar, sidebar, content area |
| **Test** | Visual regression test |
| **Verify** | Responsive at mobile/desktop |
| **Stream** | Frontend |

#### T022 - Create dashboard layout [P]

| Item | Detail |
|------|--------|
| **Files** | `src/app/dashboard/layout.tsx` |
| **Change** | Protected route wrapper, loading states |
| **Test** | Unauthenticated redirects to login |
| **Verify** | Auth state persists |
| **Stream** | Frontend |

---

## Phase 2.5: Risk Mitigation

### R1. GitHub API Cache (T023-T028)

**Parallel Stream**: Node.js Worker (can develop independently)
**Contract**: Wraps existing GitHub activity interface

#### T023 - Add Redis to Docker Compose [P]

| Item | Detail |
|------|--------|
| **Files** | `docker-compose.yml` |
| **Change** | Add Redis service (port 6379) |
| **Test** | `docker-compose up redis` succeeds |
| **Verify** | `redis-cli ping` returns PONG |
| **Stream** | All |

#### T024 - Install Redis dependencies [P]

| Item | Detail |
|------|--------|
| **Files** | `package.json` |
| **Change** | Add `ioredis`, `@types/ioredis` |
| **Test** | `pnpm install` succeeds |
| **Verify** | Import works |
| **Stream** | Agent |

#### T025 - Create GitHub Token Pool Manager

| Item | Detail |
|------|--------|
| **Files** | `src/workers/node/activities/github-token-pool.ts` |
| **Change** | TokenState interface, getAvailableToken, updateTokenState |
| **Test** | `tests/workers/node/github-token-pool.test.ts` - rotation logic |
| **Verify** | Tokens rotate on rate limit |
| **Stream** | Agent |
| **Contract** | `risk-analysis.md` R1 implementation |

#### T026 - Create GitHub Request Cache

| Item | Detail |
|------|--------|
| **Files** | `src/workers/node/activities/github-cache.ts` |
| **Change** | Redis cache layer, ETag support, fetchWithCache |
| **Test** | `tests/workers/node/github-cache.test.ts` - cache hit/miss |
| **Verify** | 304 responses use cache |
| **Stream** | Agent |

#### T027 - Integrate Token Pool with Octokit

| Item | Detail |
|------|--------|
| **Files** | `src/workers/node/activities/github.ts` |
| **Change** | Wrap Octokit with TokenPool and Cache |
| **Test** | `tests/workers/node/github.test.ts` - integration |
| **Verify** | Rate limit headers update token state |
| **Stream** | Agent |

#### T028 - Add multi-token environment config

| Item | Detail |
|------|--------|
| **Files** | `src/env.js` |
| **Change** | Add GITHUB_TOKENS (comma-separated), REDIS_URL |
| **Test** | Validation fails if missing |
| **Verify** | Multiple tokens parsed correctly |
| **Stream** | All |

### R2. AI Fallback Chain (T029-T035)

**Parallel Stream**: Python Worker (can develop independently)
**Contract**: Maintains `AnalyzeOutput` interface

#### T029 - Create AI Provider interface [P]

| Item | Detail |
|------|--------|
| **Files** | `src/workers/python/activities/ai_providers/__init__.py` |
| **Change** | AIProvider ABC, AnalyzeInput, AnalyzeOutput dataclasses |
| **Test** | `tests/workers/python/test_ai_providers.py` - interface |
| **Verify** | Type hints correct |
| **Stream** | Agent |
| **Contract** | `risk-analysis.md` R2 implementation |

#### T030 - Implement Qwen Provider [P]

| Item | Detail |
|------|--------|
| **Files** | `src/workers/python/activities/ai_providers/qwen.py` |
| **Change** | DashScope API integration, circuit breaker |
| **Test** | `tests/workers/python/test_qwen_provider.py` - mock API |
| **Verify** | Failure count triggers unavailable |
| **Stream** | Agent |

#### T031 - Implement OpenAI Provider [P]

| Item | Detail |
|------|--------|
| **Files** | `src/workers/python/activities/ai_providers/openai.py` |
| **Change** | OpenAI API integration |
| **Test** | `tests/workers/python/test_openai_provider.py` - mock API |
| **Verify** | Prompt format correct |
| **Stream** | Agent |

#### T032 - Implement Template Fallback [P]

| Item | Detail |
|------|--------|
| **Files** | `src/workers/python/activities/ai_providers/template.py` |
| **Change** | Structured report from raw data (no AI) |
| **Test** | `tests/workers/python/test_template_provider.py` |
| **Verify** | Always returns valid output |
| **Stream** | Agent |

#### T033 - Create AI Service Facade

| Item | Detail |
|------|--------|
| **Files** | `src/workers/python/activities/ai_facade.py` |
| **Change** | Fallback chain: Qwen → OpenAI → Template |
| **Test** | `tests/workers/python/test_ai_facade.py` - fallback logic |
| **Verify** | Provider field indicates which was used |
| **Stream** | Agent |

#### T034 - Update analyze_repo_data activity

| Item | Detail |
|------|--------|
| **Files** | `src/workers/python/activities/analyzer.py` |
| **Change** | Use AIServiceFacade instead of direct DashScope |
| **Test** | `tests/workers/python/test_analyzer.py` - integration |
| **Verify** | Output matches AnalyzeOutput schema |
| **Stream** | Agent |

#### T035 - Add OpenAI fallback config

| Item | Detail |
|------|--------|
| **Files** | `src/env.js`, `src/workers/python/.env.example` |
| **Change** | Add OPENAI_API_KEY (optional) |
| **Test** | App starts without OpenAI key |
| **Verify** | Fallback degrades gracefully |
| **Stream** | All |

### R3. Concurrency Control (T036-T038)

**Dependency**: Requires T051-T053 (workflow definitions)
**Integrate After**: Phase 4 workflows defined

#### T036 - Update processDailyUpdates workflow

| Item | Detail |
|------|--------|
| **Files** | `src/temporal/workflows.ts` |
| **Change** | Add jitter (0-60min), batch size 10, 5s delay between batches |
| **Test** | `tests/temporal/workflows.test.ts` - concurrency |
| **Verify** | Max 10 concurrent child workflows |
| **Stream** | Agent |
| **Contract** | `risk-analysis.md` R3 implementation |

#### T037 - Update processWeeklyUpdates workflow

| Item | Detail |
|------|--------|
| **Files** | `src/temporal/workflows.ts` |
| **Change** | Same jitter/batch logic as daily |
| **Test** | `tests/temporal/workflows.test.ts` |
| **Verify** | Consistent with daily workflow |
| **Stream** | Agent |

#### T038 - Configure Temporal Schedule jitter

| Item | Detail |
|------|--------|
| **Files** | `src/temporal/schedules.ts` |
| **Change** | Add `jitter: '1h'` to schedule specs |
| **Test** | Schedule appears in Temporal UI |
| **Verify** | Execution times vary within window |
| **Stream** | Agent |

---

## Phase 3: US1 - 订阅管理

### Parallel Tracks

```
┌───────────────────┐    ┌───────────────────┐    ┌───────────────────┐
│   Backend Track   │    │   Agent Track     │    │  Frontend Track   │
│                   │    │                   │    │                   │
│ T039 Router setup │    │ T044 Octokit [P]  │    │ T046 Card [P]     │
│ T040 list query   │    │ T045 validate     │    │ T047 Form [P]     │
│ T041 create mut   │    │                   │    │ T048 List [P]     │
│ T042 update mut   │    │                   │    │ T049 List page    │
│ T043 delete mut   │    │                   │    │ T050 New page     │
└─────────┬─────────┘    └─────────┬─────────┘    └─────────┬─────────┘
          │                        │                        │
          └────────────────────────┴────────────────────────┘
                                   │
                       Contract: trpc-routers.md
```

#### T039 - Create subscription tRPC router

| Item | Detail |
|------|--------|
| **Files** | `src/server/api/routers/subscription.ts` |
| **Change** | Router setup with protected procedures |
| **Test** | `tests/server/routers/subscription.test.ts` |
| **Verify** | Auth middleware works |
| **Stream** | Backend |
| **Contract** | `trpc-routers.md` Subscription Router |

#### T040 - Implement subscription.list

| Item | Detail |
|------|--------|
| **Files** | `src/server/api/routers/subscription.ts` |
| **Change** | Query with cursor pagination, status filter |
| **Test** | Pagination, filter by status |
| **Verify** | Output matches contract |
| **Stream** | Backend |

#### T041 - Implement subscription.create

| Item | Detail |
|------|--------|
| **Files** | `src/server/api/routers/subscription.ts` |
| **Change** | GitHub URL validation, duplicate check |
| **Test** | Duplicate rejection, invalid URL rejection |
| **Verify** | Error codes match contract |
| **Stream** | Backend |

#### T042 - Implement subscription.update

| Item | Detail |
|------|--------|
| **Files** | `src/server/api/routers/subscription.ts` |
| **Change** | Cycle/status changes, ownership check |
| **Test** | Forbidden on wrong user |
| **Verify** | Partial updates work |
| **Stream** | Backend |

#### T043 - Implement subscription.delete

| Item | Detail |
|------|--------|
| **Files** | `src/server/api/routers/subscription.ts` |
| **Change** | Soft delete, ownership check |
| **Test** | Forbidden on wrong user |
| **Verify** | Cascades to updates |
| **Stream** | Backend |

#### T044 - Create Octokit client [P]

| Item | Detail |
|------|--------|
| **Files** | `src/workers/node/activities/github.ts` |
| **Change** | Octokit with retry/throttling plugins |
| **Test** | `tests/workers/node/github.test.ts` |
| **Verify** | Respects rate limits |
| **Stream** | Agent |

#### T045 - Implement validateRepository

| Item | Detail |
|------|--------|
| **Files** | `src/workers/node/activities/github.ts` |
| **Change** | Check repo exists and is public |
| **Test** | Private repo returns false |
| **Verify** | 404 handled gracefully |
| **Stream** | Agent |

#### T046-T048 - UI Components [P]

| Task | Files | Test |
|------|-------|------|
| T046 SubscriptionCard | `src/components/subscription/SubscriptionCard.tsx` | Visual test |
| T047 AddSubscriptionForm | `src/components/subscription/AddSubscriptionForm.tsx` | Form validation |
| T048 SubscriptionList | `src/components/subscription/SubscriptionList.tsx` | Pagination |

**Stream**: Frontend
**Contract**: tRPC type inference from T039-T043

#### T049-T050 - Pages

| Task | Files | Test |
|------|-------|------|
| T049 List page | `src/app/subscriptions/page.tsx` | E2E subscription flow |
| T050 New page | `src/app/subscriptions/new/page.tsx` | E2E add subscription |

---

## Phase 4: US2 - 自动更新

### Parallel Tracks

```
┌───────────────────┐    ┌───────────────────┐    ┌───────────────────┐
│  Workflow Track   │    │  Activity Track   │    │  Frontend Track   │
│                   │    │                   │    │                   │
│ T051 main wf      │    │ T054 fetch        │    │ T063 button [P]   │
│ T052 daily wf     │    │ T055 getDaily [P] │    │ T064 progress [P] │
│ T053 weekly wf    │    │ T056 getWeekly[P] │    │                   │
│                   │    │ T057 saveUpdate   │    │                   │
│ T061 daily sched  │    │ T058 updateStatus │    │                   │
│ T062 weekly sched │    │                   │    │                   │
└─────────┬─────────┘    └─────────┬─────────┘    └─────────┬─────────┘
          │                        │                        │
          └────────────────────────┴────────────────────────┘
                                   │
                       Contract: temporal-workflows.md
```

#### T051 - Define githubSentinelWorkflow

| Item | Detail |
|------|--------|
| **Files** | `src/temporal/workflows.ts` |
| **Change** | 5-step workflow per contract |
| **Test** | `tests/temporal/workflows.test.ts` - happy path, error handling |
| **Verify** | Steps execute in order |
| **Stream** | Agent |
| **Contract** | `temporal-workflows.md` Section 1 |

#### T052-T053 - Batch workflows

| Task | Change | Test |
|------|--------|------|
| T052 processDailyUpdates | Child workflow fan-out | Max 10 concurrent |
| T053 processWeeklyUpdates | Same pattern, weekly filter | Same tests |

#### T054 - Implement fetchGitHubUpdates

| Item | Detail |
|------|--------|
| **Files** | `src/workers/node/activities/github.ts` |
| **Change** | Fetch commits, issues, PRs for date range |
| **Test** | `tests/workers/node/github.test.ts` - API integration |
| **Verify** | Output matches FetchOutput |
| **Stream** | Agent |
| **Contract** | `temporal-workflows.md` Activity Definitions |

#### T055-T058 - Database activities

| Task | Files | Test |
|------|-------|------|
| T055 getDailySubscriptions [P] | `database.ts` | Query returns ACTIVE + DAILY |
| T056 getWeeklySubscriptions [P] | `database.ts` | Query returns ACTIVE + WEEKLY |
| T057 saveRepositoryUpdate | `database.ts` | JSON fields persisted |
| T058 updateSubscriptionStatus | `database.ts` | Status transitions |

#### T059-T060 - tRPC endpoints

| Task | Files | Test |
|------|-------|------|
| T059 triggerUpdate | `subscription.ts` | Workflow starts |
| T060 getStatus | `subscription.ts` | Progress polling |

#### T061-T062 - Schedules

| Task | Change | Verify |
|------|--------|--------|
| T061 daily schedule | Cron `0 2 * * *` | Temporal UI shows schedule |
| T062 weekly schedule | Cron `0 2 * * 1` | Temporal UI shows schedule |

#### T063-T064 - UI updates [P]

| Task | Files |
|------|-------|
| T063 Update Now button | `SubscriptionCard.tsx` |
| T064 UpdateProgress | `UpdateProgress.tsx` |

---

## Phase 5: US3 - AI报告

### Python Worker Focus

```
┌───────────────────────────────────────────────────────────────┐
│                     Python Worker Track                       │
│                                                               │
│  T065 analyze_repo_data ──▶ T066 prompts ──▶ T067 register   │
└───────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌───────────────────────────────────────────────────────────────┐
│                     Node.js Worker Track                      │
│                                                               │
│  T068 saveReport                                              │
└───────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌───────────────────────────────────────────────────────────────┐
│                     Workflow Integration                      │
│                                                               │
│  T069 Add analyzeRepoData call to githubSentinelWorkflow     │
└───────────────────────────────────────────────────────────────┘
```

#### T065 - Implement analyze_repo_data

| Item | Detail |
|------|--------|
| **Files** | `src/workers/python/activities/analyzer.py` |
| **Change** | Use AIServiceFacade, qwen-max model |
| **Test** | `tests/workers/python/test_analyzer.py` |
| **Verify** | Output is valid Markdown |
| **Stream** | Agent |
| **Contract** | `temporal-workflows.md` Python Activities |

#### T066 - Create prompt template

| Item | Detail |
|------|--------|
| **Files** | `src/workers/python/activities/prompts.py` |
| **Change** | System prompt for repo analysis |
| **Test** | Prompt produces consistent format |
| **Verify** | Includes commits, issues, PRs sections |
| **Stream** | Agent |

#### T067 - Register Python activities

| Item | Detail |
|------|--------|
| **Files** | `src/workers/python/activities/__init__.py` |
| **Change** | Export analyze_repo_data |
| **Test** | Worker imports succeed |
| **Verify** | Activity appears in worker registration |
| **Stream** | Agent |

#### T068 - Implement saveReport

| Item | Detail |
|------|--------|
| **Files** | `src/workers/node/activities/database.ts` |
| **Change** | Save Report with repositoryUpdateId link |
| **Test** | `tests/workers/node/database.test.ts` |
| **Verify** | Relations correct |
| **Stream** | Agent |

#### T069 - Workflow integration

| Item | Detail |
|------|--------|
| **Files** | `src/temporal/workflows.ts` |
| **Change** | Add Step 3: analyzeRepoData call (python-queue) |
| **Test** | E2E workflow test |
| **Verify** | Cross-queue activity works |
| **Stream** | Agent |

#### T070-T071 - tRPC Router

| Task | Files | Test |
|------|-------|------|
| T070 report router | `report.ts` | Router setup |
| T071 report.generate | `report.ts` | Workflow trigger |

---

## Phase 6-10: Remaining Phases

(Abbreviated - same format as above)

### Phase 6: US4 - 历史报告 (T072-T082)

- **Backend**: T072-T073 (report.list, report.getById)
- **Frontend**: T074-T078 (ReportCard, ReportList, ReportDetail, pages)
- **Agent**: T079-T082 (cleanupReports workflow, activities, schedule)

### Phase 7: US5 - 更新周期 (T083-T085)

- **Frontend Only**: CycleSelector component, form/card updates

### Phase 8: US6 - 搜索项目 (T086-T092)

- **Backend**: T086-T087 (search router)
- **Agent**: T088 (searchRepositories activity)
- **Frontend**: T089-T092 (SearchBar, SearchResultCard, SearchResults, page)

### Phase 9: Notification System (T093-T103)

- **Backend**: T093-T096 (notification router)
- **Agent**: T097-T100 (sendNotifications, sendEmail, createSiteNotification, workflow integration)
- **Frontend**: T101-T103 (NotificationBell, NotificationList, settings page)

### Phase 10: Polish (T104-T111)

- **All Streams**: Loading states, error boundaries, toast, logging, security, performance

---

## Verification Checklist

### Per-Task Verification

| Check | Method |
|-------|--------|
| Files match plan | Diff against expected paths |
| Tests pass | `pnpm test <path>` |
| Types compile | `pnpm tsc --noEmit` |
| Lint passes | `pnpm lint` |
| Contract matches | Review against contract file |

### Per-Phase Verification

| Check | Method |
|-------|--------|
| All tasks complete | `grep -c '\[x\]' tasks.md` |
| Integration works | Run checkpoint test |
| No regressions | Full test suite |
| Build succeeds | `pnpm build` |

### MVP Verification (After Phase 5)

| Check | Method |
|-------|--------|
| E2E flow works | Manual test: register → subscribe → trigger → view report |
| Performance OK | No visible latency on actions |
| Error handling | Test invalid inputs, network failures |
| Security | No obvious vulnerabilities |

---

## Contract Files Reference

| Contract | Purpose | Consumers |
|----------|---------|-----------|
| `data-model.md` | Prisma schema, validations | DB, Backend |
| `trpc-routers.md` | API input/output schemas | Backend, Frontend |
| `temporal-workflows.md` | Workflow definitions, activities | Agent |
| `risk-analysis.md` | Mitigation implementations | Agent |
| `interfaces.ts` | Shared TypeScript types | All |
