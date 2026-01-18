# tRPC API Contract: 实时进度流

**Feature**: 006-realtime-progress-stream
**Date**: 2026-01-06

## 1. Subscription Endpoint

### `hackerNews.subscribeProgress`

实时订阅抓取任务的进度事件流。

#### Type
`subscription`

#### Authentication
`protectedProcedure` (requires logged-in user)

#### Input Schema
```typescript
z.object({
  jobId: z.string().min(1),
  lastEventId: z.string().nullish(), // 用于断线重连
})
```

#### Output Schema (Yielded Events)
```typescript
z.object({
  id: z.string(),
  jobId: z.string(),
  userId: z.string(),
  type: z.enum([
    'STARTED', 'FETCHING_IDS', 'FETCHING_DETAILS',
    'FETCHING_CONTENT', 'GENERATING_SUMMARY', 'RANKING',
    'SAVING', 'COMPLETED', 'FAILED', 'CANCELLED'
  ]),
  step: z.object({
    name: z.string(),
    current: z.number(),
    total: z.number(),
    status: z.enum(['pending', 'in_progress', 'completed', 'failed']),
  }),
  message: z.string(),
  detail: z.object({
    url: z.string().optional(),
    title: z.string().optional(),
    success: z.boolean().optional(),
    error: z.string().optional(),
    duration: z.number().optional(),
  }).optional(),
  timestamp: z.date(),
})
```

#### Behavior
1. 验证用户有权限查看该 job（job 必须由该用户触发）
2. 如果提供 `lastEventId`，先返回该 ID 之后的所有历史事件
3. 然后通过 Redis Pub/Sub 订阅新事件
4. 使用 `tracked(event.id, event)` 返回事件，支持客户端自动重连
5. 客户端断开时自动清理 Redis 订阅

#### Error Codes
- `UNAUTHORIZED`: 用户未登录
- `FORBIDDEN`: 用户无权查看该任务
- `NOT_FOUND`: 任务不存在

#### Example Usage (Client)
```typescript
// React hook
const { data, error, status } = api.hackerNews.subscribeProgress.useSubscription(
  { jobId, lastEventId },
  {
    enabled: !!jobId,
    onData: (event) => {
      // Update progress UI
      setProgressEvents(prev => [...prev, event]);
    },
    onError: (err) => {
      console.error('Subscription error:', err);
    },
  }
);
```

---

## 2. Query Endpoints

### `hackerNews.getProgressHistory`

获取任务的历史进度事件（用于页面刷新后恢复显示）。

#### Type
`query`

#### Authentication
`protectedProcedure`

#### Input Schema
```typescript
z.object({
  jobId: z.string().min(1),
})
```

#### Output Schema
```typescript
z.object({
  events: z.array(progressEventSchema),
  job: z.object({
    id: z.string(),
    status: z.enum(['IN_PROGRESS', 'COMPLETED', 'FAILED']),
    startedAt: z.date(),
    completedAt: z.date().nullable(),
  }),
})
```

#### Behavior
1. 验证用户有权限查看该 job
2. 返回该任务的所有进度事件（按时间升序）
3. 同时返回任务的当前状态

---

### `hackerNews.getActiveJob`

获取当前用户是否有进行中的任务（用于页面加载时检测）。

#### Type
`query`

#### Authentication
`protectedProcedure`

#### Input Schema
`void` (no input)

#### Output Schema
```typescript
z.object({
  hasActiveJob: z.boolean(),
  job: z.object({
    id: z.string(),
    status: z.enum(['IN_PROGRESS', 'COMPLETED', 'FAILED']),
    startedAt: z.date(),
  }).nullable(),
})
```

#### Behavior
1. 查询该用户最近触发的 `IN_PROGRESS` 状态任务
2. 如果有，返回任务信息
3. 用于前端自动重连进度流

---

## 3. Mutation Endpoints (Modified)

### `hackerNews.triggerFetch` (Modified)

现有端点，需要修改返回值以包含 `jobId`。

#### Output Schema (Updated)
```typescript
z.object({
  success: z.boolean(),
  jobId: z.string().nullable(),    // 新增：用于订阅进度
  message: z.string(),
  alreadyRunning: z.boolean(),
})
```

---

## 4. SSE Configuration

### tRPC Server Configuration

```typescript
// src/server/api/trpc.ts
import { initTRPC } from '@trpc/server';

export const t = initTRPC.context<Context>().create({
  sse: {
    ping: {
      enabled: true,
      intervalMs: 15000, // 15 秒心跳
    },
    maxDurationMs: 10 * 60 * 1000, // 最长 10 分钟
  },
});
```

### Client Link Configuration

```typescript
// src/trpc/react.tsx
import { splitLink, httpSubscriptionLink, httpBatchLink } from '@trpc/client';

export const api = createTRPCNext<AppRouter>({
  config() {
    return {
      links: [
        splitLink({
          condition: (op) => op.type === 'subscription',
          true: httpSubscriptionLink({
            url: getUrl(),
          }),
          false: httpBatchLink({
            url: getUrl(),
          }),
        }),
      ],
    };
  },
});
```

---

## 5. Error Handling

### Subscription Errors

| Error Code | HTTP Status | Description | Client Action |
|------------|-------------|-------------|---------------|
| `UNAUTHORIZED` | 401 | Not logged in | Redirect to login |
| `FORBIDDEN` | 403 | Not your job | Show error message |
| `NOT_FOUND` | 404 | Job doesn't exist | Show "task not found" |
| `INTERNAL_SERVER_ERROR` | 500 | Server error | Show retry button |

### Automatic Reconnection

tRPC SSE 支持自动重连。使用 `tracked()` 确保重连后从断点继续：

```typescript
// Server-side
yield tracked(event.id, event);

// Client-side - tRPC 会自动传递 lastEventId
```
