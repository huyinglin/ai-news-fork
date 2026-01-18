# Research: 实时进度流 (Realtime Progress Stream)

**Feature**: 006-realtime-progress-stream
**Date**: 2026-01-06
**Status**: Complete

## 1. Redis Pub/Sub with ioredis

### Key Findings

1. **Separate Connections Required**: ioredis 要求订阅者和发布者使用独立的 Redis 连接。订阅模式下的连接无法执行其他命令。

2. **基本模式**:
```typescript
// 需要两个独立的 Redis 实例
const sub = new Redis(); // 订阅者
const pub = new Redis(); // 发布者

// 订阅频道
sub.subscribe('hn:progress:{jobId}', (err, count) => {
  if (err) console.error('Subscribe failed:', err);
});

// 监听消息
sub.on('message', (channel, message) => {
  const event = JSON.parse(message);
  // 处理进度事件
});

// 发布消息
pub.publish('hn:progress:{jobId}', JSON.stringify(progressEvent));
```

3. **Pattern Subscription**: 支持模式订阅 (`psubscribe`), 可用于监听某个用户的所有任务。

4. **清理**: 订阅者断开连接后需要 `unsubscribe()` 清理。

### 项目现状

- `src/lib/redis.ts` 已有单例 Redis 客户端
- 需要扩展以支持专用的 pub/sub 连接
- Worker 进程需要独立的发布连接

## 2. tRPC SSE Subscription

### Key Findings

1. **httpSubscriptionLink**: tRPC v11 原生支持 SSE 订阅，无需 WebSocket 服务器。

2. **Server-side Implementation**:
```typescript
import { tracked } from '@trpc/server';
import { z } from 'zod';

export const progressRouter = router({
  subscribe: protectedProcedure
    .input(z.object({
      jobId: z.string(),
      lastEventId: z.string().nullish(),
    }))
    .subscription(async function* (opts) {
      const { jobId, lastEventId } = opts.input;

      // 1. 获取历史事件 (用于重连)
      if (lastEventId) {
        const history = await getEventsAfter(jobId, lastEventId);
        for (const event of history) {
          yield tracked(event.id, event);
        }
      }

      // 2. 订阅新事件
      for await (const event of subscribeToProgress(jobId, opts.signal)) {
        yield tracked(event.id, event);
      }
    }),
});
```

3. **Client-side Configuration**:
```typescript
import { splitLink, httpSubscriptionLink, httpBatchLink } from '@trpc/client';

const trpcClient = createTRPCClient<AppRouter>({
  links: [
    splitLink({
      condition: (op) => op.type === 'subscription',
      true: httpSubscriptionLink({
        url: '/api/trpc',
      }),
      false: httpBatchLink({
        url: '/api/trpc',
      }),
    }),
  ],
});
```

4. **`tracked()` Helper**: 自动管理事件 ID，支持客户端断线重连时从上次接收的事件继续。

5. **Ping Keep-alive**: 可配置服务端定期发送 ping 消息保持连接活跃:
```typescript
const t = initTRPC.create({
  sse: {
    ping: { enabled: true, intervalMs: 2000 },
  },
});
```

### 项目现状

- 项目使用 T3 Stack (tRPC + Next.js)
- 需要确认 tRPC 版本是否支持 subscription (v11+)
- 需要配置 splitLink 以路由 subscription 请求

## 3. Temporal Activity 中发布消息

### Key Findings

1. **Activity 适合 I/O 操作**: 根据 Temporal 最佳实践，所有非确定性操作（包括 Redis 发布）应在 Activity 中执行。

2. **推荐模式**:
```typescript
// Activity: 发布进度事件
export async function publishProgress(
  jobId: string,
  event: HNProgressEvent
): Promise<void> {
  const pub = getRedisPublisher();
  const channel = `hn:progress:${jobId}`;

  // 1. 发布到 Redis
  await pub.publish(channel, JSON.stringify(event));

  // 2. 持久化到数据库 (用于重连)
  await db.hNProgressEvent.create({
    data: {
      jobId,
      ...event,
    },
  });
}

// Workflow: 调用 Activity
export async function hnFetchWorkflow(input: HNFetchInput): Promise<void> {
  const activities = proxyActivities<HNActivities>({ /*...*/ });

  await activities.publishProgress(jobId, {
    type: 'STARTED',
    step: { name: '任务启动', current: 0, total: 7, status: 'in_progress' },
    message: '正在初始化抓取任务...',
  });

  // ... 执行抓取步骤 ...
}
```

3. **Heartbeat**: 对于长时间运行的 Activity，使用 heartbeat 防止超时。

### 项目现状

- `src/temporal/workflows.ts` 已有 `hnFetchWorkflow`
- `src/workers/node/activities/hackerNews.ts` 已有相关 Activity
- 需要新增 `publishProgress` Activity 并在 workflow 各步骤调用

## 4. 降级策略

### Redis 不可用时

1. **检测**: 监听 Redis 连接错误事件
2. **降级**: 切换到数据库轮询模式
3. **恢复**: Redis 恢复后自动切换回 Pub/Sub

```typescript
// Server-side subscription with fallback
async function* subscribeToProgress(jobId: string, signal: AbortSignal) {
  const redis = getRedis();

  if (await isRedisHealthy(redis)) {
    // 使用 Redis Pub/Sub
    yield* subscribeViaRedis(jobId, signal);
  } else {
    // 降级为数据库轮询
    yield* pollFromDatabase(jobId, signal, { intervalMs: 1000 });
  }
}
```

## 5. 实现建议

### 文件组织

```
src/lib/
├── redis.ts              # MODIFY: 添加 pub/sub 连接管理
└── progress-pubsub.ts    # NEW: Pub/Sub 封装

src/server/api/routers/
└── hackerNews.ts         # MODIFY: 添加 progress subscription

src/workers/node/activities/
├── hackerNews.ts         # MODIFY: 调用 publishProgress
└── progress.ts           # NEW: publishProgress Activity
```

### 频道命名规范

```
hn:progress:{jobId}       # 单个任务进度
hn:progress:user:{userId} # 用户所有任务 (可选)
```

### 事件持久化

- 存储在 `HNProgressEvent` 表
- 与 `HNFetchJob` 关联 (级联删除)
- 支持按 `lastEventId` 查询历史

## 6. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|----------|
| Redis 连接断开 | 实时推送中断 | 自动降级为轮询 |
| SSE 连接超时 | 前端丢失更新 | 使用 tracked() 支持重连 |
| 高并发发布 | Redis 压力 | 合并短间隔事件 |
| Worker 重启 | 部分事件丢失 | 数据库持久化保证 |

## 7. 参考资料

- [ioredis Pub/Sub](https://github.com/redis/ioredis#pubsub)
- [tRPC httpSubscriptionLink](https://trpc.io/docs/client/links/httpSubscriptionLink)
- [tRPC Subscriptions](https://trpc.io/docs/subscriptions)
- [Temporal TypeScript SDK](https://docs.temporal.io/develop/typescript)
