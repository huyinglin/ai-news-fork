# Implementation Plan: GitHub Sentinel MVP

**Branch**: `001-github-sentinel-mvp` | **Date**: 2026-01-03 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/001-github-sentinel-mvp/spec.md`

## Summary

GitHub Sentinel 是一款面向开发者的 AI Agent 工具，用于定期自动获取并汇总订阅的 GitHub 仓库最新动态。系统采用 T3 Stack + Temporal 编排 + 多语言 Worker（Node/Python）架构，实现持久化执行的 GitHub 数据抓取、AI 分析和报告生成流程。

核心功能包括：
- 用户注册登录（邮箱+密码）
- 订阅管理（增删改查 GitHub 仓库）
- 自动/手动更新获取（commits, issues, PRs）
- AI 智能分析报告生成（阿里云百炼 qwen3-max）
- 站内+邮件通知系统

## Technical Context

**Language/Version**: TypeScript 5.x (Node.js 20+), Python 3.10+
**Primary Dependencies**: Next.js 14+, tRPC, Prisma, Temporal SDK, @octokit/rest, nodemailer, temporalio (Python)
**Storage**: PostgreSQL + Prisma ORM
**Testing**: Vitest (unit/integration), Playwright (e2e), pytest (Python workers)
**Target Platform**: Linux server (Docker Compose deployment)
**Project Type**: Web application (T3 Stack monorepo)
**Performance Goals**: 单仓库更新+报告生成 <5分钟, 报告加载 <2秒, 搜索响应 <3秒
**Constraints**: GitHub API 5000次/小时配额, 报告保留3个月
**Scale/Scope**: 支持50+仓库订阅/用户, 定时任务 02:00 执行

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Evidence |
|-----------|--------|----------|
| I. Durable Execution First | ✅ PASS | GitHub 数据抓取+AI分析流程 >10秒，将使用 Temporal Workflow 实现 |
| II. Polyglot Worker Architecture | ✅ PASS | Node Worker 处理 GitHub API/邮件，Python Worker 处理 AI 分析 |
| III. Type-Safe Boundaries | ✅ PASS | tRPC+Zod 输入验证，Prisma schema 作为数据模型来源，interfaces.ts 定义共享类型 |
| IV. T3 Stack Conventions | ✅ PASS | 使用 Next.js App Router, tRPC, Tailwind CSS |
| V. Separation of Concerns | ✅ PASS | UI 展示 → tRPC 路由 → Temporal Workflow → Activities 分层 |
| VI. Observability by Design | ✅ PASS | Temporal UI 可视化，结构化日志，错误上下文 |
| VII. Test & Validate | ✅ PASS | Vitest 集成测试，tRPC 契约测试，Python type hints + black |

**Gate Result**: ✅ ALL PASSED - 可进入 Phase 0

## Project Structure

### Documentation (this feature)

```text
specs/001-github-sentinel-mvp/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output (tRPC router definitions)
└── tasks.md             # Phase 2 output (/speckit.tasks command)
```

### Source Code (repository root)

```text
src/
├── app/                      # Next.js App Router Pages
│   ├── (auth)/               # 认证相关页面 (登录/注册)
│   ├── dashboard/            # 主仪表板
│   ├── subscriptions/        # 订阅管理页面
│   ├── reports/              # 报告列表和详情页面
│   └── settings/             # 用户设置页面
├── components/               # React 组件
│   ├── ui/                   # 基础 UI 组件 (shadcn/ui)
│   ├── subscription/         # 订阅相关组件
│   ├── report/               # 报告相关组件
│   └── layout/               # 布局组件
├── server/                   # T3 Backend
│   ├── api/
│   │   ├── routers/          # tRPC Routers
│   │   │   ├── auth.ts       # 认证路由
│   │   │   ├── subscription.ts # 订阅路由
│   │   │   ├── report.ts     # 报告路由
│   │   │   └── search.ts     # 搜索路由
│   │   └── trpc.ts           # tRPC 配置
│   ├── auth/                 # 认证逻辑
│   └── temporal-client.ts    # Temporal Client 单例
├── temporal/                 # Temporal Workflow 定义
│   ├── workflows.ts          # 主工作流
│   ├── interfaces.ts         # 共享类型定义
│   └── schedules.ts          # 定时任务配置
└── workers/
    ├── node/                 # Node.js Worker
    │   ├── activities/
    │   │   ├── github.ts     # GitHub API 活动
    │   │   ├── email.ts      # 邮件发送活动
    │   │   └── database.ts   # 数据库操作活动
    │   └── worker.ts         # Worker 启动脚本
    └── python/               # Python Worker
        ├── activities/
        │   ├── analyzer.py   # AI 分析活动
        │   └── reporter.py   # 报告生成活动
        └── worker.py         # Worker 启动脚本

prisma/
└── schema.prisma             # 数据库模型定义

tests/
├── integration/              # 集成测试
├── unit/                     # 单元测试
└── e2e/                      # 端到端测试
```

**Structure Decision**: 采用 T3 Stack 标准结构，符合项目章程的目录组织要求。Temporal workflows 和 workers 按语言分离，支持多语言协作。

## Complexity Tracking

> 无违规需要说明，所有设计均符合项目章程原则。
