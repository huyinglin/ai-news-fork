# Implementation Plan: Hacker News 热点新闻聚合器

**Branch**: `005-hackernews-aggregator` | **Date**: 2026-01-05 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/005-hackernews-aggregator/spec.md`

## Summary

Hacker News 热点新闻聚合器是 GitHub Sentinel 的扩展功能，用于定时抓取 Hacker News 热点新闻，通过 LLM 进行内容分析、摘要生成和热度排序，为用户提供高质量的技术资讯聚合服务。

核心功能包括：
- 通过 HN 官方 API 获取热门故事（每次抓取 100 条，保存 Top 50）
- LLM 内容摘要生成（100-200 字）
- LLM 综合热度排序（HN 分数 + 技术深度 + 实用性 + 时效性）
- 全局抓取频率配置（每天/每4小时/每8小时）
- 手动触发抓取（防止并发重复）
- 新闻列表页面（标题+摘要，分页，搜索）
- 新闻详情页面（摘要+原文+来源链接）

## Technical Context

**Language/Version**: TypeScript 5.x (Node.js 20+)
**Primary Dependencies**: Next.js 14+, tRPC, Prisma, Temporal SDK, node-fetch/axios (HN API)
**Storage**: PostgreSQL + Prisma ORM
**Testing**: Vitest (unit/integration), Playwright (e2e)
**Target Platform**: Linux server (Docker Compose deployment)
**Project Type**: Web application feature (T3 Stack monorepo extension)
**Performance Goals**: 新闻列表加载 <3秒, 搜索响应 <2秒, 单条摘要生成 <5秒
**Constraints**: 原文抓取单条超时 10秒, 每次保存 Top 50 条

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Evidence |
|-----------|--------|----------|
| I. Durable Execution First | ✅ PASS | HN 数据抓取+LLM 分析流程 >10秒，使用 Temporal Workflow 实现 |
| II. Polyglot Worker Architecture | ✅ PASS | Node Worker 处理 HN API 抓取、网页内容抓取、LLM 调用 |
| III. Type-Safe Boundaries | ✅ PASS | tRPC+Zod 输入验证，Prisma schema 作为数据模型来源 |
| IV. T3 Stack Conventions | ✅ PASS | 使用 Next.js App Router, tRPC, Tailwind CSS, shadcn/ui |
| V. Separation of Concerns | ✅ PASS | UI 展示 → tRPC 路由 → Temporal Workflow → Activities 分层 |
| VI. Observability by Design | ✅ PASS | Temporal UI 可视化，结构化日志，抓取任务状态跟踪 |
| VII. Test & Validate | ✅ PASS | Vitest 集成测试，tRPC 契约测试 |

**Gate Result**: ✅ ALL PASSED - 可进入 Phase 0

## Project Structure

### Documentation (this feature)

```text
specs/005-hackernews-aggregator/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output (tRPC router definitions)
└── tasks.md             # Phase 2 output (/speckit.tasks command)
```

### Source Code (repository root additions)

```text
src/
├── app/
│   └── hacker-news/              # HN 热点新闻页面
│       ├── page.tsx              # 新闻列表页
│       └── [id]/
│           └── page.tsx          # 新闻详情页
├── components/
│   └── hacker-news/              # HN 相关组件
│       ├── NewsCard.tsx          # 新闻卡片组件
│       ├── NewsList.tsx          # 新闻列表组件
│       ├── NewsDetail.tsx        # 新闻详情组件
│       ├── SearchBar.tsx         # 搜索栏组件
│       └── FetchStatus.tsx       # 抓取状态组件
├── server/
│   └── api/routers/
│       └── hackerNews.ts         # HN tRPC 路由
├── temporal/
│   └── workflows/
│       └── hn-fetch.ts           # HN 抓取工作流
└── workers/
    └── node/
        └── activities/
            └── hackerNews.ts     # HN 相关活动

prisma/
└── schema.prisma                 # 新增 HN 相关模型
```

**Structure Decision**: 复用现有 T3 Stack 结构，新增 `/hacker-news` 路由和相关组件。Temporal workflow 处理抓取流程，确保持久化执行。

## Complexity Tracking

> 无违规需要说明，所有设计均符合项目章程原则。

## Phase Artifacts

- [research.md](./research.md) - 技术研究与决策
- [data-model.md](./data-model.md) - 数据模型设计
- [contracts/](./contracts/) - API 契约定义
- [quickstart.md](./quickstart.md) - 快速启动指南
