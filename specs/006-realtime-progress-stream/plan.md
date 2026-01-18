# Implementation Plan: 实时进度流 (Realtime Progress Stream)

**Branch**: `006-realtime-progress-stream` | **Date**: 2026-01-06 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/006-realtime-progress-stream/spec.md`

## Summary

为 Hacker News 抓取功能添加实时进度流展示，使用 Redis Pub/Sub 在 Worker 和 Next.js 服务器之间传递进度事件，通过 tRPC SSE Subscription 将进度实时推送到前端。进度事件与任务记录生命周期一致，支持页面刷新后恢复查看。

## Technical Context

**Language/Version**: TypeScript 5.x (Node.js 20+)
**Primary Dependencies**: Next.js 16+, tRPC (with SSE subscription), ioredis, Temporal SDK, Prisma
**Storage**: PostgreSQL + Prisma (进度事件持久化), Redis (Pub/Sub 消息传递)
**Testing**: Playwright (E2E), Vitest (unit/integration)
**Target Platform**: Web application (Linux server + modern browsers)
**Project Type**: Web application (T3 Stack)
**Performance Goals**: 进度事件延迟 <500ms，任务启动反馈 <1s
**Constraints**: Redis 不可用时优雅降级为轮询，用户隔离（仅能查看自己的任务）
**Scale/Scope**: 单用户单任务进度流，~10 个进度事件类型

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Durable Execution First | ✅ Pass | HN 抓取已是 Temporal Workflow，进度发布在 Activity 中执行 |
| II. Polyglot Worker Architecture | ✅ Pass | 进度发布通过 Node Worker Activity，不需要 Python |
| III. Type-Safe Boundaries | ✅ Pass | tRPC + Zod 验证，共享类型在 interfaces.ts |
| IV. T3 Stack Conventions | ✅ Pass | 使用 tRPC subscription (SSE)，Tailwind 样式 |
| V. Separation of Concerns | ✅ Pass | Worker 发布事件，Server 中转，Frontend 展示 |
| VI. Observability by Design | ✅ Pass | 进度事件本身提供可观察性，持久化支持调试 |
| VII. Test & Validate | ✅ Pass | E2E 测试已生成，需补充单元测试 |

## Project Structure

### Documentation (this feature)

```text
specs/006-realtime-progress-stream/
├── plan.md              # This file
├── spec.md              # Feature specification (completed)
├── checklists/          # Quality checklists
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
└── tasks.md             # Phase 2 output (/speckit.tasks)
```

### Source Code (repository root)

```text
src/
├── app/
│   └── (protected)/hacker-news/
│       └── components/
│           └── ProgressPanel.tsx    # NEW: 进度面板组件
├── server/
│   └── api/
│       ├── routers/
│       │   └── hackerNews.ts        # MODIFY: 添加 progress subscription
│       └── schemas/
│           └── hackerNews.ts        # MODIFY: 添加进度事件 schema
├── lib/
│   └── redis.ts                     # MODIFY: 添加 Pub/Sub 支持
├── temporal/
│   └── interfaces/
│       └── hackerNews.ts            # MODIFY: 添加进度事件类型
└── workers/
    └── node/
        └── activities/
            ├── hackerNews.ts        # MODIFY: 发布进度事件
            └── progress.ts          # NEW: 进度发布 Activity

prisma/
└── schema.prisma                    # MODIFY: 添加 HNProgressEvent 模型

e2e/
└── realtime-progress.spec.ts        # EXISTS: E2E 测试 (已生成)

tests/
├── integration/
│   └── progress-stream.test.ts      # NEW: 集成测试
└── unit/
    └── progress-publisher.test.ts   # NEW: 单元测试
```

**Structure Decision**: 使用现有 T3 Stack 结构，在现有 hackerNews 模块基础上扩展。新增进度发布 Activity 和前端进度面板组件。

## Complexity Tracking

> **No violations** - 设计符合所有 Constitution 原则

## Implementation Phases

### Phase 0: Research (Covered by this plan)

- Redis Pub/Sub 模式在 ioredis 中的实现
- tRPC SSE subscription 实现方式
- Temporal Activity 中发布消息的最佳实践

### Phase 1: Design Artifacts

- `data-model.md`: HNProgressEvent Prisma 模型，进度事件类型定义
- `contracts/`: tRPC subscription 接口，Redis 频道命名规范
- `quickstart.md`: 本地开发环境设置，测试进度流的步骤

### Phase 2: Tasks (via /speckit.tasks)

1. **后端基础设施**
   - 添加 HNProgressEvent Prisma 模型
   - 实现 Redis Pub/Sub 封装 (publishProgress, subscribeProgress)
   - 创建进度发布 Activity

2. **Workflow 集成**
   - 修改 hnFetchWorkflow 在各步骤发布进度事件
   - 实现进度事件持久化

3. **tRPC Subscription**
   - 添加 progress.subscribe 端点
   - 实现 Redis → SSE 转发
   - 添加用户隔离验证

4. **前端组件**
   - 实现 ProgressPanel 组件
   - 添加自动重连逻辑
   - 实现展开/收起详情

5. **测试与验收**
   - 运行 E2E 测试
   - 验证性能指标 (SC-001 ~ SC-006)

## Next Steps

运行 `/speckit.tasks` 生成详细的任务分解清单。
