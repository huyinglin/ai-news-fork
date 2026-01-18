# Data Model: 实时进度流 (Realtime Progress Stream)

**Feature**: 006-realtime-progress-stream
**Date**: 2026-01-06
**Status**: Complete

## 1. Prisma Schema Changes

### New Enum: HNProgressEventType

```prisma
enum HNProgressEventType {
  STARTED           // 任务开始
  FETCHING_IDS      // 获取文章 ID 列表
  FETCHING_DETAILS  // 获取文章详情
  FETCHING_CONTENT  // 抓取文章内容
  GENERATING_SUMMARY // 生成中文摘要
  RANKING           // AI 排序
  SAVING            // 保存到数据库
  COMPLETED         // 任务完成
  FAILED            // 任务失败
  CANCELLED         // 任务取消
}

enum HNProgressStepStatus {
  PENDING      // 等待中
  IN_PROGRESS  // 进行中
  COMPLETED    // 已完成
  FAILED       // 失败
}
```

### New Model: HNProgressEvent

```prisma
// ============================================
// HNProgressEvent - 进度事件记录
// 006-realtime-progress-stream
// ============================================
model HNProgressEvent {
  id        String               @id @default(cuid())
  jobId     String               // 关联的抓取任务 ID
  userId    String               // 触发任务的用户 ID (用于隔离)
  type      HNProgressEventType  // 事件类型

  // 步骤信息 (JSON)
  stepName     String            // 步骤名称
  stepCurrent  Int               // 当前进度
  stepTotal    Int               // 总数
  stepStatus   HNProgressStepStatus // 步骤状态

  // 消息
  message   String               @db.VarChar(500)  // 进度消息

  // 详细信息 (可选)
  detail    Json?                // { url?, title?, success?, error?, duration? }

  // 时间
  createdAt DateTime             @default(now())

  // Relations
  job  HNFetchJob @relation(fields: [jobId], references: [id], onDelete: Cascade)
  user User       @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([jobId, createdAt])
  @@index([userId, createdAt])
  @@map("hn_progress_events")
}
```

### Modified Model: HNFetchJob

```prisma
model HNFetchJob {
  // ... existing fields ...

  // NEW: Relations for progress events
  progressEvents HNProgressEvent[]

  // ... existing indexes ...
}
```

### Modified Model: User

```prisma
model User {
  // ... existing fields ...

  // NEW: Relations for progress events
  hnProgressEvents HNProgressEvent[]

  // ... existing relations ...
}
```

## 2. TypeScript Type Definitions

### File: `src/temporal/interfaces/hackerNews.ts`

```typescript
// ============================================
// Progress Event Types
// 006-realtime-progress-stream
// ============================================

export type HNProgressEventType =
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

export type HNProgressStepStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'failed';

export interface HNProgressStep {
  name: string;
  current: number;
  total: number;
  status: HNProgressStepStatus;
}

export interface HNProgressDetail {
  url?: string;
  title?: string;
  success?: boolean;
  error?: string;
  duration?: number;  // milliseconds
}

export interface HNProgressEvent {
  id: string;
  jobId: string;
  userId: string;
  type: HNProgressEventType;
  step: HNProgressStep;
  message: string;
  detail?: HNProgressDetail;
  timestamp: Date;
}

// For tRPC subscription input
export interface SubscribeProgressInput {
  jobId: string;
  lastEventId?: string | null;
}

// For frontend display
export interface ProgressPanelState {
  jobId: string | null;
  status: 'idle' | 'running' | 'completed' | 'failed' | 'cancelled';
  steps: HNProgressStep[];
  events: HNProgressEvent[];
  stats: {
    elapsed: number;  // seconds
    success: number;
    failed: number;
    skipped: number;
  };
}
```

## 3. Zod Schemas

### File: `src/server/api/schemas/hackerNews.ts`

```typescript
import { z } from 'zod';

// ============================================
// Progress Event Schemas
// 006-realtime-progress-stream
// ============================================

export const progressEventTypeSchema = z.enum([
  'STARTED',
  'FETCHING_IDS',
  'FETCHING_DETAILS',
  'FETCHING_CONTENT',
  'GENERATING_SUMMARY',
  'RANKING',
  'SAVING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
]);

export const progressStepStatusSchema = z.enum([
  'pending',
  'in_progress',
  'completed',
  'failed',
]);

export const progressStepSchema = z.object({
  name: z.string(),
  current: z.number().int().min(0),
  total: z.number().int().min(0),
  status: progressStepStatusSchema,
});

export const progressDetailSchema = z.object({
  url: z.string().optional(),
  title: z.string().optional(),
  success: z.boolean().optional(),
  error: z.string().optional(),
  duration: z.number().optional(),
}).optional();

export const progressEventSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  userId: z.string(),
  type: progressEventTypeSchema,
  step: progressStepSchema,
  message: z.string(),
  detail: progressDetailSchema,
  timestamp: z.date(),
});

export const subscribeProgressInputSchema = z.object({
  jobId: z.string().min(1),
  lastEventId: z.string().nullish(),
});

export type HNProgressEventInput = z.infer<typeof progressEventSchema>;
export type SubscribeProgressInput = z.infer<typeof subscribeProgressInputSchema>;
```

## 4. Redis Channel Schema

### Channel Naming Convention

```
hn:progress:{jobId}
```

### Message Format (JSON)

```json
{
  "id": "clxyz123...",
  "jobId": "clxyz456...",
  "userId": "clxyz789...",
  "type": "FETCHING_CONTENT",
  "step": {
    "name": "抓取文章内容",
    "current": 5,
    "total": 20,
    "status": "in_progress"
  },
  "message": "正在抓取: Building AI Agents with LLMs",
  "detail": {
    "url": "https://example.com/article",
    "title": "Building AI Agents with LLMs",
    "success": true,
    "duration": 1234
  },
  "timestamp": "2026-01-06T10:30:00.000Z"
}
```

## 5. Database Indexes

The model includes indexes optimized for common queries:

| Index | Purpose |
|-------|---------|
| `(jobId, createdAt)` | 按任务查询进度事件，按时间排序 |
| `(userId, createdAt)` | 用户隔离查询，查看自己的所有任务 |

## 6. Data Lifecycle

### Creation
- Progress events created by `publishProgress` Activity
- Stored in both Redis (Pub/Sub) and PostgreSQL (persistence)

### Retention
- Events tied to `HNFetchJob` via foreign key
- Cascade delete: job deleted → events deleted
- No separate TTL needed

### Query Patterns
1. **Subscribe (real-time)**: Redis Pub/Sub
2. **Reconnect (history)**: `SELECT * FROM hn_progress_events WHERE jobId = ? AND createdAt > lastEventTimestamp ORDER BY createdAt ASC`
3. **User isolation**: Always filter by `userId` to ensure users only see their own jobs

## 7. Migration Strategy

```bash
# Generate migration
npx prisma migrate dev --name add_hn_progress_events

# Apply to production
npx prisma migrate deploy
```
