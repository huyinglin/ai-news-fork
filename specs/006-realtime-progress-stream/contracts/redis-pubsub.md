# Redis Pub/Sub Contract: 实时进度流

**Feature**: 006-realtime-progress-stream
**Date**: 2026-01-06

## 1. Channel Naming Convention

### Pattern
```
hn:progress:{jobId}
```

### Examples
```
hn:progress:clxyz123abc456def789
hn:progress:cm1234567890abcdefgh
```

### Notes
- 每个任务一个独立频道
- jobId 使用 Prisma 生成的 CUID
- 频道生命周期与任务执行时间一致

---

## 2. Message Format

### Schema (JSON)

```json
{
  "id": "string (CUID)",
  "jobId": "string (CUID)",
  "userId": "string (CUID)",
  "type": "HNProgressEventType",
  "step": {
    "name": "string",
    "current": "number",
    "total": "number",
    "status": "pending | in_progress | completed | failed"
  },
  "message": "string (max 500 chars)",
  "detail": {
    "url": "string (optional)",
    "title": "string (optional)",
    "success": "boolean (optional)",
    "error": "string (optional)",
    "duration": "number (optional, milliseconds)"
  },
  "timestamp": "ISO 8601 string"
}
```

### Example Messages

#### STARTED
```json
{
  "id": "clxyz001",
  "jobId": "clxyz123",
  "userId": "clusr456",
  "type": "STARTED",
  "step": {
    "name": "任务启动",
    "current": 0,
    "total": 7,
    "status": "in_progress"
  },
  "message": "正在初始化抓取任务...",
  "timestamp": "2026-01-06T10:00:00.000Z"
}
```

#### FETCHING_CONTENT (with detail)
```json
{
  "id": "clxyz010",
  "jobId": "clxyz123",
  "userId": "clusr456",
  "type": "FETCHING_CONTENT",
  "step": {
    "name": "抓取文章内容",
    "current": 5,
    "total": 20,
    "status": "in_progress"
  },
  "message": "正在抓取: Building AI Agents with LLMs",
  "detail": {
    "url": "https://example.com/ai-agents",
    "title": "Building AI Agents with LLMs",
    "success": true,
    "duration": 1234
  },
  "timestamp": "2026-01-06T10:00:30.000Z"
}
```

#### COMPLETED
```json
{
  "id": "clxyz099",
  "jobId": "clxyz123",
  "userId": "clusr456",
  "type": "COMPLETED",
  "step": {
    "name": "任务完成",
    "current": 7,
    "total": 7,
    "status": "completed"
  },
  "message": "抓取完成！共获取 20 篇文章",
  "timestamp": "2026-01-06T10:02:15.000Z"
}
```

#### FAILED
```json
{
  "id": "clxyz050",
  "jobId": "clxyz123",
  "userId": "clusr456",
  "type": "FAILED",
  "step": {
    "name": "生成摘要",
    "current": 4,
    "total": 7,
    "status": "failed"
  },
  "message": "生成摘要失败：API 调用超时",
  "detail": {
    "error": "OpenAI API timeout after 30s"
  },
  "timestamp": "2026-01-06T10:01:45.000Z"
}
```

---

## 3. Event Type Specifications

| Type | Step Name | When Emitted |
|------|-----------|--------------|
| `STARTED` | 任务启动 | 工作流开始执行 |
| `FETCHING_IDS` | 获取文章列表 | 开始获取 HN Top Stories IDs |
| `FETCHING_DETAILS` | 获取文章详情 | 开始获取每篇文章的元数据 |
| `FETCHING_CONTENT` | 抓取文章内容 | 通过 Firecrawl 抓取原文 (多次发送) |
| `GENERATING_SUMMARY` | 生成摘要 | 开始调用 LLM 生成中文摘要 |
| `RANKING` | AI 排序 | 开始根据相关性排序 |
| `SAVING` | 保存数据 | 开始写入数据库 |
| `COMPLETED` | 任务完成 | 工作流成功结束 |
| `FAILED` | 任务失败 | 工作流遇到致命错误 |
| `CANCELLED` | 任务取消 | 用户手动取消 |

---

## 4. Step Progress Guidelines

### Standard Steps (total = 7)

```
0: STARTED         (任务启动)
1: FETCHING_IDS    (获取文章列表)
2: FETCHING_DETAILS (获取文章详情)
3: FETCHING_CONTENT (抓取文章内容) - 可能多次发送
4: GENERATING_SUMMARY (生成摘要)
5: RANKING         (AI 排序)
6: SAVING          (保存数据)
7: COMPLETED       (任务完成)
```

### FETCHING_CONTENT Sub-progress

```
step.name = "抓取文章内容"
step.current = 当前已完成数量
step.total = 需要抓取的总数量 (通常 20)
step.status = "in_progress"
```

每抓取完成一篇文章发送一条消息，包含 `detail` 字段。

---

## 5. Publisher Implementation

### Location
`src/workers/node/activities/progress.ts`

### Interface
```typescript
export async function publishProgress(
  jobId: string,
  userId: string,
  event: Omit<HNProgressEvent, 'id' | 'jobId' | 'userId' | 'timestamp'>
): Promise<void>
```

### Implementation Notes
1. 生成唯一事件 ID (CUID)
2. 添加 timestamp
3. 发布到 Redis 频道
4. 同时持久化到数据库
5. 捕获 Redis 错误但不抛出 (降级)

---

## 6. Subscriber Implementation

### Location
`src/lib/progress-pubsub.ts`

### Interface
```typescript
export async function* subscribeProgress(
  jobId: string,
  signal: AbortSignal
): AsyncGenerator<HNProgressEvent>
```

### Implementation Notes
1. 创建专用 Redis 订阅连接
2. 订阅 `hn:progress:{jobId}` 频道
3. 解析 JSON 消息并 yield
4. 监听 AbortSignal 以清理订阅
5. Redis 不可用时降级为数据库轮询

---

## 7. Error Handling

### Publisher Errors
- Redis 连接失败：记录日志，跳过发布 (不影响主流程)
- 数据库写入失败：记录日志，继续尝试 Redis 发布

### Subscriber Errors
- Redis 连接失败：自动降级为数据库轮询 (1s 间隔)
- 消息解析失败：记录日志，跳过该消息

### Graceful Degradation
```typescript
async function* subscribeProgress(jobId: string, signal: AbortSignal) {
  try {
    const sub = await getRedisSubscriber();
    yield* subscribeViaRedis(sub, jobId, signal);
  } catch (error) {
    console.warn('Redis unavailable, falling back to polling');
    yield* pollFromDatabase(jobId, signal, { intervalMs: 1000 });
  }
}
```

---

## 8. Performance Considerations

### Message Size
- 单条消息估计 ~500 bytes
- 一次抓取任务约 30-50 条消息
- 总数据量 ~25KB

### Publish Rate
- 最快情况：每秒 1-2 条消息 (内容抓取阶段)
- 不需要合并或限流

### Connection Management
- 每个订阅者一个 Redis 连接
- 发布者复用连接
- 订阅者断开时立即清理
