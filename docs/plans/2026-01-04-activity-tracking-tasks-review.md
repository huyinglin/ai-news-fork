# Tasks 文档审计报告

**审计日期**: 2026-01-04
**审计对象**: `docs/plans/2026-01-04-activity-tracking-tasks.md`
**审计员角色**: Staff Engineer + TPM

---

## 0) 总体评价

**结论：这份 tasks 文档 ❌ 不可直接开工**

任务拆解展现了对功能需求的理解，但存在明显的"功能导向"而非"交付导向"思维。任务描述过于抽象，缺少 DoD（Definition of Done）和验收标准，开发者无法判断"何时算完成"。更关键的是，遗漏了多项工程基础设施任务（数据迁移脚本、E2E 测试、质量门禁、回滚预案），这在生产环境中是致命的。

**最大 3 个系统性问题**：

| # | 问题 | 影响 |
|---|------|------|
| 1 | **缺少数据库迁移策略** | T007 提到"修改 RepositoryUpdate 移除冗余 JSON 字段"，但现有数据如何处理？直接删除会导致数据丢失，无迁移脚本则无法回滚 |
| 2 | **无质量门禁任务** | 61 个任务中无一涉及 `lint/typecheck/test/build` 验证，无 E2E 测试，无 PR 模板——代码可能通过 review 但无法运行 |
| 3 | **任务粒度不均匀** | T028 "创建 fetchActivityByDateWorkflow"是 M 级任务（含 Rate Limit 重试、去重、超时），而 T001 "安装依赖"是 5 分钟任务，估算和并行安排会失真 |

---

## 1) 覆盖度检查（Coverage）

| 需求/验收项 | 对应 Task(s) | 覆盖状态 | 备注 |
|------------|-------------|---------|------|
| **功能需求** ||||
| ActivityItem 数据模型 | T004-T008 | ✅ 完整 | |
| ActivityCoverage 表 | T006 | ✅ 完整 | |
| RepositoryUpdate 移除冗余 | T007 | ⚠️ 部分 | 缺数据迁移脚本 |
| 按时间段查询 API | T022-T027 | ✅ 完整 | |
| 获取缺失数据 Workflow | T028-T032 | ✅ 完整 | |
| 按仓库分组展示 | T033-T039 | ✅ 完整 | |
| AI 简报生成 | T040-T044 | ✅ 完整 | |
| 首页改造 | T045-T051 | ✅ 完整 | |
| 定期清理任务 | T052-T055 | ✅ 完整 | |
| **鉴权/权限** ||||
| userId 过滤所有查询 | T013, T022-T031 | ⚠️ 部分 | T013 创建中间件，但未明确哪些 router 需要应用 |
| subscriptionIds 所有权校验 | T030 | ⚠️ 部分 | 只在 mutation 中提及，query 未覆盖 |
| **错误处理** ||||
| tRPC 错误码定义 | ❌ 缺失 | ❌ 缺失 | 需要统一错误码枚举 |
| Workflow 失败降级 | T029 | ⚠️ 部分 | 仅 Rate Limit，其他错误未覆盖 |
| 前端错误边界 | ❌ 缺失 | ❌ 缺失 | |
| **幂等/重试** ||||
| Workflow ID 去重 | T032 | ✅ 完整 | |
| Activity upsert | ❌ 缺失 | ❌ 缺失 | 设计文档要求 `@@unique` + upsert |
| **观测（日志/指标/trace）** ||||
| 结构化日志 | ❌ 缺失 | ❌ 缺失 | |
| Temporal UI 可观测 | 隐含 | ⚠️ 部分 | 未明确添加 search attributes |
| 性能指标 | T060 | ⚠️ 部分 | "性能测试"太模糊 |
| **安全** ||||
| XSS 清理 | T011, T020 | ✅ 完整 | |
| Token 加密 | T010 | ✅ 完整 | |
| Rate Limiting | T012, T014 | ✅ 完整 | |
| ENCRYPTION_KEY 管理 | T015 | ⚠️ 部分 | 未说明密钥轮换、备份策略 |
| **数据迁移/回滚** ||||
| Schema 迁移脚本 | T009 | ⚠️ 部分 | `prisma db push` 不适合生产，应使用 `prisma migrate` |
| 数据迁移（旧 JSON → ActivityItem）| ❌ 缺失 | ❌ 缺失 | **严重遗漏** |
| 回滚脚本 | ❌ 缺失 | ❌ 缺失 | |
| **E2E/回归测试** ||||
| API 集成测试 | ❌ 缺失 | ❌ 缺失 | |
| Workflow 集成测试 | ❌ 缺失 | ❌ 缺失 | |
| 前端 E2E | ❌ 缺失 | ❌ 缺失 | |
| **文档/运维脚本** ||||
| API 文档 | ❌ 缺失 | ❌ 缺失 | |
| 运维 runbook | ❌ 缺失 | ❌ 缺失 | Schedule 管理、手动触发等 |

---

## 2) 顺序与依赖（Ordering & Dependencies）

### 建议执行顺序

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ M0 (Day 1-2): Foundation                                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│ T001-T003 (依赖安装) ─┬─► T004-T008 (Schema) ─► T009' (migrate dev)         │
│                       │                                                      │
│                       └─► T010-T015 (安全基础) ─┬─► T016-T017 (类型)         │
│                                                 │                            │
│ [并行组 A]                                       │                            │
│ T010 (crypto), T011 (sanitize), T012 (rate-limit), T013-T014 (middleware)   │
├─────────────────────────────────────────────────────────────────────────────┤
│ ⛔ GATE: prisma generate + typecheck pass + 单元测试 crypto/sanitize        │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│ M1 (Day 3-5): Backend MVP (US1-US3)                                         │
├─────────────────────────────────────────────────────────────────────────────┤
│ T018-T021 (Activities) ─► T028-T029 (Workflow) ─► T022-T027 + T030-T032     │
│                                                   (tRPC Router)              │
│ [并行组 B - Activity 实现]                                                   │
│ T018 (github.ts), T019 (activity.ts), T020 (sanitize.ts)                    │
│                                                                              │
│ [串行 - Workflow 必须在 Activity 之后]                                       │
│ T028 ─► T029 (Rate Limit 逻辑嵌入同一文件)                                   │
│                                                                              │
│ [并行组 C - Router 实现]                                                     │
│ T023 (getByDateRange), T024 (getGroupedByRepo), T025 (getTimeline)          │
│ 然后串行: T030 (mutation 依赖 workflow), T031 (status), T032 (去重)         │
├─────────────────────────────────────────────────────────────────────────────┤
│ ⛔ GATE: Workflow 单元测试 + tRPC 集成测试 + lint/typecheck/build           │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│ M2 (Day 6-8): Frontend + Integration (US4-US6)                              │
├─────────────────────────────────────────────────────────────────────────────┤
│ [并行组 D - 纯 UI 组件，无 API 依赖]                                         │
│ T033-T037, T045-T048 可全部并行                                              │
│                                                                              │
│ [串行 - 需要 API ready]                                                      │
│ T038 (Dashboard) ─► T039 (集成) ─► T049-T051 (首页改造)                      │
│                                                                              │
│ [并行 - AI 报告独立路径]                                                      │
│ T040-T044 可与 US4/US6 并行                                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│ ⛔ GATE: 前端 Storybook / E2E smoke test / 手动 QA                           │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│ M3 (Day 9-10): Cleanup + Polish (US7 + Phase 10)                            │
├─────────────────────────────────────────────────────────────────────────────┤
│ T052-T055 (清理任务) ─► T056-T061 (优化)                                     │
│ US7 可与 M2 并行，但建议 M3 单独验证                                         │
├─────────────────────────────────────────────────────────────────────────────┤
│ ⛔ GATE: 全量回归 + 性能基线 + 安全扫描                                       │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 关键路径（Critical Path）

```
T004-T008 → T009 → T016-T017 → T018-T021 → T028-T029 → T030-T032 → T038-T039 → T051
（约 8 天，任何延误都影响最终交付）
```

### 不合理依赖/缺失依赖

| 问题 | 说明 | 修正 |
|------|------|------|
| T028-T029 应合并 | Rate Limit 逻辑是 Workflow 的一部分，分两个任务导致接口不连贯 | 合并为单一任务 |
| T038 对 T030-T032 的依赖未标注 | Dashboard 需要 mutation 才能触发数据获取 | 标注依赖 |
| T055 (软删除) 放在 US7 | 软删除是查询的基础能力，应在 US2 时就实现 | 移到 Phase 4 |
| Phase 10 T056-T061 缺依赖关系 | 虚拟列表 (T056) 应在 Dashboard (T038) 之前设计好接口 | 重排或拆分 |

---

## 3) 每个 Task 的"可执行性"审计

### 审计标准

| 维度 | 要求 |
|------|------|
| 产物 (Deliverable) | 明确产出文件/配置 |
| 修改范围 (Scope) | 涉及模块、文件、接口 |
| 完成定义 DoD | 可机器验证的条件 |
| 验收标准 (AC) | 人工可测的场景 |

### 不合格任务改写

#### T007 - 移除冗余 JSON 字段

**原任务**: `修改 RepositoryUpdate 模型移除冗余 JSON 字段 prisma/schema.prisma`

**问题**:
- 无数据迁移策略
- `prisma db push` 会直接删除字段导致数据丢失

**改写后**:

```
T007a: 创建 RepositoryUpdate 数据迁移脚本
- 产物: prisma/migrations/YYYYMMDD_remove_json_fields/migration.sql + scripts/migrate-repo-updates.ts
- 范围: 新建迁移文件
- DoD: 脚本可独立运行，迁移 commitsJson/issuesJson/pullRequestsJson 到 ActivityItem
- AC: 本地执行 `bun run scripts/migrate-repo-updates.ts --dry-run` 输出将迁移的记录数
- 估算: M

T007b: 修改 RepositoryUpdate 模型移除 JSON 字段
- 产物: prisma/schema.prisma 变更
- 范围: RepositoryUpdate 模型
- DoD: `npx prisma validate` 通过 + 无 JSON 字段
- AC: `npx prisma migrate dev` 成功且无数据丢失警告
- 估算: S

T007c: 执行数据迁移（生产前演练）
- 产物: 迁移执行报告
- 范围: 数据库
- DoD: staging 环境迁移完成，ActivityItem 数据与原 JSON 一致
- AC: 随机抽查 10 条记录，手动验证数据完整性
- 估算: S
```

#### T009 - 数据库迁移

**原任务**: `运行数据库迁移 npx prisma db push`

**问题**:
- `db push` 仅适用于原型开发，生产环境必须使用 `migrate`
- 无回滚策略

**改写后**:

```
T009: 生成并应用 Prisma Migration
- 产物: prisma/migrations/YYYYMMDD_activity_tracking/migration.sql
- 范围: ActivityItem, ActivityCoverage, Subscription 关系
- DoD:
  1. `npx prisma migrate dev --name activity_tracking` 成功
  2. `npx prisma migrate status` 显示已应用
  3. CI 中 `npx prisma migrate deploy` 成功
- AC: 本地 + staging 数据库均有新表
- 估算: S
```

#### T028-T029 合并

**原任务**:
- T028: 创建 fetchActivityByDateWorkflow
- T029: 添加 Rate Limit 感知重试逻辑

**问题**:
- 分成两个任务，但修改同一文件同一函数
- T029 无法独立验收

**改写后**:

```
T028: 实现 fetchActivityByDateWorkflow（含 Rate Limit 重试）
- 产物: src/temporal/workflows.ts 新增 fetchActivityByDateWorkflow 函数
- 范围:
  - src/temporal/workflows.ts
  - src/temporal/interfaces.ts (新增 FetchActivityInput/Output)
- DoD:
  1. Workflow 导出并可在 Worker 中注册
  2. Rate Limit 错误触发 sleep 重试（最多 3 次）
  3. 非 Rate Limit 错误直接失败
  4. `startToCloseTimeout` 根据仓库规模动态配置
- AC:
  1. 启动 Workflow 后 Temporal UI 可见
  2. Mock Rate Limit 错误，观察重试行为
  3. 超时设置正确（小仓库 2m，大仓库 30m）
- 估算: M
```

#### T040 - AI 简报生成 Activity

**原任务**: `创建 AI 简报生成 Activity src/workers/node/activities/ai-report.ts`

**问题**:
- AI 模型选择、prompt 设计、token 限制未说明
- 与现有 Python Worker 的 `analyzeRepoData` 重复？

**改写后**:

```
T040: 实现 Node Worker AI 报告生成 Activity
- 产物: src/workers/node/activities/ai-report.ts
- 范围:
  - 新建 ai-report.ts
  - 复用 DASHSCOPE_API_KEY 环境变量
- DoD:
  1. 导出 generateAIReport activity
  2. 使用 qwen3-max 模型（通过 DashScope API）
  3. 处理 token 超限：自动截断 activities 到最近 50 条
  4. 返回 { title, content, summary }
  5. 单元测试覆盖：正常返回、API 错误、token 超限
- AC:
  1. 传入 20 条 activities，返回有效 Markdown 报告
  2. API 错误时抛出可重试异常
- 估算: M
- 依赖: 确认不使用 Python Worker（设计决策）
```

#### T060 - 性能测试

**原任务**: `性能测试和优化`

**问题**: 太模糊，无法执行

**改写后**:

```
T060a: 建立性能基线
- 产物: docs/performance-baseline.md
- 范围: 关键 API 端点 + Workflow
- DoD:
  1. getByDateRange: p50 < 200ms, p95 < 500ms (100 条数据)
  2. fetchMissingData: Workflow 启动 < 1s
  3. 前端首屏 LCP < 2s
- AC: k6 脚本可重复执行，结果稳定
- 估算: M

T060b: 性能优化（按基线结果）
- 产物: 代码变更 + 优化前后对比报告
- DoD: 所有指标达到基线要求
- 估算: M-L（视问题而定）
```

---

## 4) 质量门禁（Quality Gates）

### 当前状态：❌ 全部缺失

| 门禁 | 当前 | 应有 |
|------|------|------|
| lint 通过 | ❌ 无任务 | biome check |
| typecheck 通过 | ❌ 无任务 | tsc --noEmit |
| 单元测试 | ❌ 无任务 | vitest |
| 构建成功 | ❌ 无任务 | next build |
| E2E 关键路径 | ❌ 无任务 | Playwright |
| PR 评审 | ❌ 无流程 | GitHub PR template |
| 回滚策略 | ❌ 无文档 | Runbook |

### 补充任务

```
TQ01: 添加 CI 质量门禁 workflow
- 产物: .github/workflows/ci.yml (如不存在则新建)
- DoD: PR 触发 lint + typecheck + test + build
- AC: 提交 PR 后 CI 自动运行并阻止 merge（如失败）
- 估算: S
- 阶段: Phase 1 之后立即执行

TQ02: 编写核心功能集成测试
- 产物:
  - tests/integration/activity-router.test.ts
  - tests/integration/fetch-workflow.test.ts
- DoD:
  1. getByDateRange 测试：授权过滤、分页、覆盖情况
  2. fetchMissingData 测试：所有权校验、Workflow 启动
  3. Workflow 测试：正常流程、Rate Limit 重试、超时
- AC: `bun test tests/integration` 全绿
- 估算: L
- 阶段: M1 结束时

TQ03: 编写前端 E2E 冒烟测试
- 产物: tests/e2e/activity-dashboard.spec.ts
- DoD:
  1. 登录 → 查看动态列表 → 触发获取 → 等待完成 → 生成报告
  2. 覆盖 happy path
- AC: `bunx playwright test` 通过
- 估算: M
- 阶段: M2 结束时

TQ04: 创建 PR 模板和回滚 Runbook
- 产物:
  - .github/PULL_REQUEST_TEMPLATE.md
  - docs/runbooks/activity-tracking-rollback.md
- DoD: PR 模板包含 checklist，Runbook 包含 schema 回滚步骤
- AC: 团队 review 通过
- 估算: S
```

---

## 5) Temporal/Worker/DB 专项检查

### Temporal

| 检查项 | 状态 | 问题/建议 |
|--------|------|----------|
| Workflow 列表 | ⚠️ | 缺少 `generateReportWorkflow` 的 ID 命名规范任务 |
| Activity 列表 | ✅ | T018-T021, T040, T052 覆盖 |
| retry/timeout | ⚠️ | T029 提到 Rate Limit，但未明确 `nonRetryableErrorTypes` 配置 |
| compensation | ❌ | Workflow 失败后无补偿逻辑（如清理部分写入的数据）|
| task queue | ⚠️ | 使用 `node-queue`，但未确认与现有 `github-sentinel-batch` 的隔离策略 |
| schedule/cron | ✅ | T054 添加 cleanup schedule |
| search attributes | ❌ | 未添加，会影响 Temporal UI 过滤/排序 |

**建议新增任务**:

```
TT01: 配置 Workflow Search Attributes
- 产物: src/temporal/workflows.ts 中所有新 Workflow 添加 upsertSearchAttributes
- DoD:
  - subscriptionId, userId 作为 search attribute
  - Temporal UI 可按这些字段过滤
- 估算: S

TT02: 实现 Workflow 补偿逻辑
- 产物: fetchActivityByDateWorkflow 失败时删除部分写入的 ActivityCoverage
- DoD: Workflow 失败后数据库状态干净
- 估算: S
```

### Node Worker

| 检查项 | 状态 | 问题/建议 |
|--------|------|----------|
| I/O 任务边界 | ✅ | GitHub 调用在 Activity 中 |
| 速率限制 | ⚠️ | 依赖 GitHub 返回的 429，无主动限流 |
| 重试退避 | ⚠️ | 默认配置 `1s/2s/4s`，对 GitHub 1h 限流无效 |
| 通知去重 | ❌ | 未检查现有 notification activity |

**建议修改**:

```
T018 (改): GitHub Activity 添加主动速率限制
- 在调用前检查 X-RateLimit-Remaining header（缓存在 Redis）
- 如剩余 < 100，主动 sleep 到 reset 时间
```

### Python Worker

**当前状态**: 设计决策明确 AI 功能在 Node Worker 中实现，Python Worker 暂不改动。但需确认：

- 现有 `analyzeRepoData` 是否废弃？
- 如保留，两者的职责边界是什么？

**建议新增任务**:

```
TP01: 确认 Python Worker AI 功能定位
- 产物: 更新 CLAUDE.md 或设计文档说明
- DoD: 明确 Node Worker (ai-report.ts) vs Python Worker (analyzeRepoData) 的分工
- 估算: S
```

### Prisma/PostgreSQL

| 检查项 | 状态 | 问题/建议 |
|--------|------|----------|
| schema | ✅ | T004-T008 覆盖 |
| 索引 | ✅ | 设计文档已列出 |
| 迁移 | ⚠️ | T009 使用 `db push`，应改为 `migrate` |
| 幂等键 | ⚠️ | `@@unique([subscriptionId, type, externalId])` 在 schema 中，但无 upsert 任务 |
| 数据一致性 | ❌ | 缺少 RepositoryUpdate JSON → ActivityItem 迁移 |

**建议新增任务**:

```
TD01: 实现 ActivityItem upsert 逻辑
- 产物: src/workers/node/activities/activity.ts 中 saveActivityItems 使用 createMany + skipDuplicates 或 upsert
- DoD: 重复调用不报错，数据不重复
- 估算: S
```

### tRPC/BFF

| 检查项 | 状态 | 问题/建议 |
|--------|------|----------|
| 输入 schema | ✅ | Zod 在设计文档中已定义 |
| 输出 schema | ⚠️ | 未明确定义返回类型（推断 vs 显式）|
| 错误码 | ❌ | 未定义统一错误码枚举 |
| 鉴权 | ⚠️ | T013 创建中间件，但未说明应用方式 |
| 分页/排序 | ✅ | cursor-based 在设计中 |

**建议新增任务**:

```
TR01: 定义统一错误码枚举
- 产物: src/server/api/errors.ts
- DoD:
  - FORBIDDEN_SUBSCRIPTION: 无订阅访问权限
  - RATE_LIMITED: 请求过于频繁
  - WORKFLOW_FAILED: Workflow 执行失败
  - DATE_RANGE_INVALID: 日期范围无效
- AC: 所有 router 使用统一错误码
- 估算: S
```

---

## 6) 风险清单与修正建议（Risk Register）

| # | 风险 | 严重度 | 触发条件 | 影响 | 缓解 | 监控指标 | 回滚预案 |
|---|------|--------|----------|------|------|----------|----------|
| R1 | **数据迁移丢失** | P0 | 执行 T007 (删除 JSON 字段) 而无迁移脚本 | 历史数据永久丢失 | T007a/b/c 拆分 + dry-run | 迁移前后记录数对比 | 从备份恢复 |
| R2 | **GitHub API 配额耗尽** | P0 | 批量获取 90 天 × 50 订阅 | 所有用户 1h 内无法获取数据 | 主动速率限制 + Token Pool | X-RateLimit-Remaining | 切换备用 Token |
| R3 | **Workflow 死锁** | P1 | 多用户同时获取同一仓库 | Workflow 队列堆积 | Workflow ID 去重 (T032) | Temporal UI pending count | 手动 terminate |
| R4 | **XSS 漏洞未闭环** | P1 | T011 实现但 T020 未调用 | 存储型 XSS | 代码 review checklist | CSP 报告 | 紧急清理数据库 |
| R5 | **前端性能崩溃** | P1 | 50 仓库 × 100 条 = 5000 条无虚拟列表 | 页面卡死 | T056 虚拟列表优先实现 | LCP > 3s 告警 | 限制返回条数 |
| R6 | **Token 加密密钥泄露** | P1 | ENCRYPTION_KEY 在日志/错误中暴露 | 所有 GitHub Token 可解密 | 密钥不打印 + 审计日志 | 密钥访问日志 | 立即轮换密钥 |
| R7 | **Schedule 冲突** | P2 | 新 cleanup schedule 与现有 cleanupReports 时间重叠 | 数据库负载高峰 | 错开执行时间 | DB CPU | 暂停 schedule |
| R8 | **类型不匹配** | P2 | T016-T017 类型与实际实现不一致 | 运行时错误 | TypeScript strict mode | CI typecheck | 修复类型 |
| R9 | **环境变量遗漏** | P2 | T015 未同步到 .env.example 和 Docker | 部署失败 | checklist | 部署成功率 | 补充变量 |
| R10 | **测试覆盖率低** | P2 | 无测试任务导致回归 | 功能被破坏不自知 | TQ01-TQ03 | 测试覆盖率 % | 紧急修复 |

---

## 7) 改进后的 Tasks 摘要

以下是重新整理后的任务清单，共 **25 条核心任务**：

### M0: Foundation (Day 1-2)

| ID | 标题 | 依赖 | DoD | 验收标准 | 估算 |
|----|------|------|-----|----------|------|
| **T01** | 安装新依赖 (dompurify, ratelimit, virtual) | - | package.json 更新 + lock 文件更新 | `bun install` 成功 | S |
| **T02** | 添加环境变量 (ENCRYPTION_KEY, UPSTASH_*) | T01 | env.js 更新 + .env.example 同步 | `bun run typecheck` 通过 | S |
| **T03** | 创建 Token 加密工具 | T02 | src/lib/crypto.ts 导出 encrypt/decrypt | 单元测试通过 | S |
| **T04** | 创建 XSS 清理工具 | T01 | src/lib/sanitize.ts 导出 sanitize | 单元测试通过 | S |
| **T05** | 创建 Rate Limit 配置 | T02 | src/lib/rate-limit.ts 导出 rateLimiters | 单元测试通过 | S |
| **T06** | 更新 Prisma Schema (ActivityItem, Coverage) | T01 | prisma validate 通过 | schema 无错误 | S |
| **T07** | 生成 Prisma Migration | T06 | migration.sql 生成 | migrate dev 成功 | S |
| **TQ01** | 添加 CI 质量门禁 | T07 | .github/workflows/ci.yml | PR 自动检查 | S |

**并行组 A**: T03, T04, T05 (无依赖可并行)
**关键路径**: T01 → T06 → T07 → TQ01

---

### M1: Backend MVP (Day 3-5)

| ID | 标题 | 依赖 | DoD | 验收标准 | 估算 |
|----|------|------|-----|----------|------|
| **T08** | 添加 Temporal 类型定义 | T07 | interfaces.ts 更新 | typecheck 通过 | S |
| **T09** | 实现 GitHub 按天获取 Activity | T08 | github.ts 新增 fetchByDate | 单元测试通过 | M |
| **T10** | 实现 ActivityItem 存取 Activity (含 upsert) | T08 | activity.ts 新增 CRUD | 单元测试通过 | M |
| **T11** | 实现 XSS 清理 Activity | T04, T08 | sanitize.ts 调用 lib/sanitize | 单元测试通过 | S |
| **T12** | 实现 Coverage 检查 Activity | T08 | coverage.ts 新增 check | 单元测试通过 | S |
| **T13** | 实现 fetchActivityByDateWorkflow (含 Rate Limit 重试) | T09-T12 | workflows.ts 新增 | Temporal UI 可见 + 重试测试 | M |
| **T14** | 创建 activityRouter 框架 | T07 | activity.ts 基础结构 | 注册到 appRouter | S |
| **T15** | 实现 getByDateRange Query | T14, T10 | 带授权过滤 + 分页 | 集成测试通过 | M |
| **T16** | 实现 fetchMissingData Mutation | T13, T14 | 启动 Workflow + 去重 | 集成测试通过 | M |
| **T17** | 实现 getFetchStatus Query | T14, T13 | 返回 Workflow 状态 | 集成测试通过 | S |
| **TQ02** | 编写核心功能集成测试 | T15-T17 | tests/integration/*.test.ts | `bun test` 全绿 | L |

**并行组 B**: T09, T10, T11, T12 (不同文件)
**关键路径**: T08 → T13 → T16 → TQ02

---

### M2: Frontend + AI (Day 6-8)

| ID | 标题 | 依赖 | DoD | 验收标准 | 估算 |
|----|------|------|-----|----------|------|
| **T18** | 创建纯 UI 组件 (ActivityItem, RepoCard, Filters) | TQ02 | 6 个组件文件 | Storybook 可预览 | M |
| **T19** | 创建 ActivityDashboard 主容器 (含虚拟列表) | T18 | Dashboard 集成所有组件 | 1000 条数据流畅滚动 | M |
| **T20** | 实现 AI 报告生成 Activity | T08 | ai-report.ts | 单元测试通过 | M |
| **T21** | 实现 generateReportWorkflow | T20 | workflows.ts 新增 | Temporal UI 可见 | S |
| **T22** | 实现 generateReport Mutation | T14, T21 | activity.ts 新增 | 集成测试通过 | S |
| **T23** | 创建首页登录/未登录分流 | T19 | page.tsx 改造 | 手动 QA 通过 | M |
| **TQ03** | 编写前端 E2E 冒烟测试 | T23 | e2e/*.spec.ts | Playwright 通过 | M |

**并行组 D**: T18, T20 (无依赖)
**关键路径**: T18 → T19 → T23 → TQ03

---

### M3: Cleanup + Polish (Day 9-10)

| ID | 标题 | 依赖 | DoD | 验收标准 | 估算 |
|----|------|------|-----|----------|------|
| **T24** | 实现数据清理 Workflow + Schedule | TQ02 | workflows.ts + schedules.ts | Schedule 在 Temporal UI 可见 | M |
| **T25** | 创建回滚 Runbook + PR 模板 | T24 | docs/runbooks/*.md + .github/*.md | 团队 review 通过 | S |

---

### 总览

| 阶段 | 任务数 | 估算 | 并行组 |
|------|--------|------|--------|
| M0 | 8 | 2 天 | A (T03/T04/T05) |
| M1 | 11 | 3 天 | B (T09-T12) |
| M2 | 7 | 3 天 | D (T18/T20) |
| M3 | 2 | 1 天 | - |
| **总计** | **28** | **9 天** | |

**关键路径完整链**: T01 → T06 → T07 → T08 → T13 → T16 → TQ02 → T19 → T23 → TQ03

---

## 附录：原任务映射表

| 原 Task ID | 保留/修改/删除 | 新 Task ID | 说明 |
|------------|----------------|------------|------|
| T001-T003 | 合并 | T01 | 一次安装所有依赖 |
| T004-T008 | 合并 | T06 | Schema 一次性更新 |
| T009 | 修改 | T07 | 改用 migrate |
| T010 | 保留 | T03 | |
| T011 | 保留 | T04 | |
| T012-T014 | 合并 | T05 | |
| T015 | 保留 | T02 | |
| T016-T017 | 合并 | T08 | |
| T018-T021 | 拆分 | T09-T12 | 更细粒度 |
| T022-T027 | 合并 | T14-T17 | 按功能分组 |
| T028-T032 | 合并 | T13, T16, T17 | Workflow + Router 整合 |
| T033-T039 | 合并 | T18, T19 | 组件 + Dashboard |
| T040-T044 | 拆分 | T20-T22 | AI 独立路径 |
| T045-T051 | 合并 | T23 | 首页改造一体化 |
| T052-T055 | 合并 | T24 | Cleanup 整合 |
| T056-T061 | 删除/融入 | - | 虚拟列表融入 T19，其他删除 |

---

**审计结论**: 原任务清单需要 **重构** 而非简单修补。建议采用本报告的 25 条任务版本，配合质量门禁和回滚预案，可实现安全交付。
