# Feature Specification: 实时进度流 (Realtime Progress Stream)

**Feature Branch**: `006-realtime-progress-stream`
**Created**: 2026-01-05
**Status**: Draft
**Input**: 使用 Redis Pub/Sub + SSE 实现 Hacker News 抓取任务的实时进度展示，类似 Deep Research 的流式体验

## Clarifications

### Session 2026-01-05

- Q: 进度事件应该持久化多长时间？ → A: 持久化到数据库，与任务记录生命周期一致（任务存在则进度存在，任务删除时进度一并删除）
- Q: 用户可以查看哪些任务的进度？ → A: 仅能查看自己触发的任务进度（用户隔离）

## 概述

为 Hacker News 抓取功能添加实时进度流展示，让用户能够实时看到抓取任务的每一个步骤，包括：获取文章列表、抓取内容、生成摘要、AI 排序等。采用 Redis Pub/Sub 作为消息中间件，通过 Server-Sent Events (SSE) 将进度事件实时推送到前端。

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 实时查看抓取进度 (Priority: P1)

作为一个已登录用户，当我点击"开始抓取"按钮后，我希望能实时看到抓取任务的每个步骤和进度，而不是只看到一个"抓取中..."的加载状态。

**Why this priority**: 这是本功能的核心价值，直接提升用户体验，让用户了解系统正在做什么，减少等待焦虑。

**Independent Test**: 可以通过触发一次抓取任务并观察 UI 是否实时显示每个步骤来独立测试。

**Acceptance Scenarios**:

1. **Given** 用户已登录且在 Hacker News 页面, **When** 用户点击"开始抓取"按钮, **Then** 页面立即显示进度面板，展示"正在获取热门文章列表..."
2. **Given** 抓取任务正在进行中, **When** 系统完成获取文章列表步骤, **Then** 进度面板实时更新显示"已获取 20 篇文章"并开始显示下一步
3. **Given** 系统正在抓取文章内容, **When** 每抓取完成一篇文章, **Then** 进度面板实时更新显示当前进度（如"抓取内容 5/20"）和具体文章标题

---

### User Story 2 - 查看详细步骤日志 (Priority: P2)

作为一个已登录用户，我希望能够展开/收起详细的步骤日志，查看每个 URL 的抓取状态（成功/失败）。

**Why this priority**: 增强透明度，帮助用户理解哪些内容抓取成功、哪些失败，对调试和反馈有帮助。

**Independent Test**: 可以通过触发抓取后点击展开详情按钮，查看是否显示每个 URL 的状态来测试。

**Acceptance Scenarios**:

1. **Given** 抓取任务正在进行内容抓取阶段, **When** 用户点击"展开详情", **Then** 显示每个 URL 的抓取状态列表（成功显示绿色勾，失败显示红色叉）
2. **Given** 详情面板已展开, **When** 新的 URL 抓取完成, **Then** 列表实时追加新的状态项，无需手动刷新

---

### User Story 3 - 查看历史任务进度 (Priority: P3)

作为一个已登录用户，当我刷新页面或重新进入时，如果有正在进行的抓取任务，我希望能自动重连并继续查看实时进度。

**Why this priority**: 提升用户体验的连续性，避免刷新页面后丢失进度状态。

**Independent Test**: 可以在抓取进行中刷新页面，观察是否自动恢复进度显示来测试。

**Acceptance Scenarios**:

1. **Given** 有抓取任务正在进行, **When** 用户刷新页面, **Then** 页面自动检测到进行中的任务并重新订阅进度流
2. **Given** 用户刚进入页面且有任务进行中, **When** 页面加载完成, **Then** 自动显示当前任务的实时进度

---

### Edge Cases

- **网络断开**: 当用户网络断开时，进度流中断，系统应在网络恢复后自动重连
- **任务超时**: 当抓取任务执行超过 15 分钟时，显示超时警告
- **并发访问**: 多个用户同时查看同一任务进度时，每个用户都应收到相同的实时更新
- **任务取消**: 用户点击取消按钮时，进度流应立即停止并显示"已取消"状态
- **消息中间件故障**: 当 Redis 不可用时，系统应优雅降级为轮询模式

## Requirements *(mandatory)*

### Functional Requirements

**进度事件发布**
- **FR-001**: 系统 MUST 在抓取任务的每个关键步骤发布进度事件
- **FR-002**: 进度事件 MUST 包含：事件类型、当前步骤、总步骤、详细消息、时间戳
- **FR-003**: 系统 MUST 支持以下进度事件类型：
  - `STARTED` - 任务开始
  - `FETCHING_IDS` - 获取文章 ID 列表
  - `FETCHING_DETAILS` - 获取文章详情
  - `FETCHING_CONTENT` - 抓取文章内容（包含每个 URL 的状态）
  - `GENERATING_SUMMARY` - 生成中文摘要
  - `RANKING` - AI 排序
  - `SAVING` - 保存到数据库
  - `COMPLETED` - 任务完成
  - `FAILED` - 任务失败
  - `CANCELLED` - 任务取消

**消息订阅与推送**
- **FR-004**: 系统 MUST 提供订阅接口，允许客户端订阅指定任务的进度流（仅限用户自己触发的任务）
- **FR-005**: 系统 MUST 通过 Server-Sent Events (SSE) 将进度事件实时推送到客户端
- **FR-006**: 系统 MUST 在客户端断开连接时自动清理订阅

**前端展示**
- **FR-007**: 前端 MUST 显示可视化的进度面板，包含步骤列表和当前状态
- **FR-008**: 前端 MUST 支持展开/收起详细日志
- **FR-009**: 前端 MUST 在任务完成或失败后显示最终状态摘要
- **FR-010**: 前端 MUST 支持自动重连机制，网络恢复后继续接收进度

**容错与降级**
- **FR-011**: 系统 MUST 在消息中间件不可用时降级为数据库轮询模式
- **FR-012**: 系统 MUST 对进度事件进行持久化（与任务记录生命周期一致），支持页面刷新后恢复进度查看

### Key Entities

- **FetchProgressEvent**: 进度事件，包含任务 ID、事件类型、步骤信息、详细消息、时间戳
- **FetchProgressStep**: 步骤信息，包含步骤名称、当前进度、总数、状态（pending/in_progress/completed/failed）
- **FetchProgressDetail**: 详细日志项，包含 URL、状态、耗时、错误信息（如有）

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 进度事件从 Worker 发出到前端展示的延迟不超过 500ms
- **SC-002**: 用户能够在 1 秒内看到任务启动的反馈
- **SC-003**: 进度面板清晰展示至少 6 个主要步骤的状态
- **SC-004**: 用户刷新页面后能在 2 秒内恢复查看进行中任务的进度
- **SC-005**: 系统在消息中间件故障时能在 5 秒内自动降级为轮询模式
- **SC-006**: 90% 的用户表示实时进度功能提升了使用体验（通过反馈收集）

## 架构设计

### 数据流

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Architecture Overview                        │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Worker    │────▶│    Redis    │────▶│  Next.js    │
│ (Activities)│ pub │   Pub/Sub   │ sub │   Server    │
└─────────────┘     └─────────────┘     └─────────────┘
       │                                       │
       │                                       │ SSE (tRPC subscription)
       ▼                                       ▼
┌─────────────┐                         ┌─────────────┐
│  Database   │◀────────────────────────│  Frontend   │
│  (Backup)   │     Query on reconnect  └─────────────┘
└─────────────┘
```

### 进度事件结构

```typescript
// 进度事件类型定义
type FetchProgressEventType =
  | 'STARTED'
  | 'FETCHING_IDS'
  | 'FETCHING_DETAILS'
  | 'FETCHING_CONTENT'
  | 'GENERATING_SUMMARY'
  | 'RANKING'
  | 'SAVING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

interface FetchProgressEvent {
  jobId: string;
  type: FetchProgressEventType;
  step: {
    name: string;
    current: number;
    total: number;
    status: 'pending' | 'in_progress' | 'completed' | 'failed';
  };
  message: string;
  detail?: {
    url?: string;
    title?: string;
    success?: boolean;
    error?: string;
  };
  timestamp: Date;
}
```

### 前端 UI 设计

```
┌─────────────────────────────────────────────────────────────────┐
│ 🔄 正在抓取 Hacker News...                              [取消] │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│ ✓ 获取热门文章列表                              完成 (20篇)    │
│ ✓ 获取文章详情                                  完成 (20/20)   │
│ ▶ 抓取文章内容                                  进行中 (12/20) │
│   ├─ ✓ tonsky.me/blog/tahoe-icons              成功 (1.2s)    │
│   ├─ ✓ cs.cmu.edu/~pavlo/blog/...              成功 (0.8s)    │
│   ├─ ⏳ tenthousandmeters.com/...              进行中...       │
│   └─ ○ quantamagazine.org/...                  等待中         │
│                                          [展开全部 ▼]          │
│ ○ 生成中文摘要                                  等待中         │
│ ○ AI 智能排序                                   等待中         │
│ ○ 保存到数据库                                  等待中         │
│                                                                 │
│ ─────────────────────────────────────────────────────────────  │
│ 耗时: 45s | 成功: 12 | 失败: 0 | 跳过: 0                       │
└─────────────────────────────────────────────────────────────────┘
```

## Assumptions

- 项目已配置 Redis 实例（用于验证码存储等功能）
- tRPC 支持 subscription（SSE）功能
- 用户在触发抓取时已完成登录认证
- Worker 进程可以访问 Redis 实例
- 前端使用 React 且支持 EventSource API

## Dependencies

- **005-hackernews-aggregator**: 本功能是对现有 HN 抓取功能的增强
- **Redis**: 用于 Pub/Sub 消息传递
- **tRPC Subscription**: 用于 SSE 推送

## Out of Scope

- 历史任务进度的永久存储和回放
- 多任务并行进度展示
- 进度数据的统计分析
- 移动端推送通知
