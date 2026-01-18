# Quickstart: 实时进度流 (Realtime Progress Stream)

**Feature**: 006-realtime-progress-stream
**Date**: 2026-01-06

## Prerequisites

确保以下服务已运行：

1. **PostgreSQL** - 数据库
2. **Redis** - Pub/Sub 消息传递
3. **Temporal Server** - 工作流调度
4. **Node Worker** - 执行抓取任务

## 1. Environment Setup

### Required Environment Variables

确保 `.env` 文件包含以下配置：

```bash
# Database
DATABASE_URL="postgresql://user:pass@localhost:5432/github_sentinel"

# Redis (for Pub/Sub)
REDIS_URL="redis://localhost:6379"

# Temporal
TEMPORAL_ADDRESS="localhost:7233"
```

### Start Services

```bash
# 方式 1: Docker Compose (推荐)
docker-compose up -d

# 方式 2: 分别启动
# Terminal 1: PostgreSQL + Redis
docker run -d --name postgres -p 5432:5432 postgres:15
docker run -d --name redis -p 6379:6379 redis:7

# Terminal 2: Temporal
temporal server start-dev

# Terminal 3: Node Worker
npm run worker:node

# Terminal 4: Next.js Dev Server
npm run dev
```

## 2. Database Migration

运行迁移以创建 `HNProgressEvent` 表：

```bash
# 生成迁移
npx prisma migrate dev --name add_hn_progress_events

# 验证 schema
npx prisma db push --dry-run
```

## 3. Verify Setup

### Check Redis Connection

```bash
# 使用 redis-cli
redis-cli ping
# Expected: PONG

# 测试 Pub/Sub
redis-cli subscribe "hn:progress:test"
# 在另一个终端:
redis-cli publish "hn:progress:test" '{"type":"TEST"}'
```

### Check Temporal Worker

```bash
# 查看 worker 日志
tail -f /tmp/worker.log

# 应该看到类似输出:
# Worker state changed { state: 'RUNNING' }
```

## 4. Manual Testing

### Step 1: Start a Fetch Job

打开浏览器访问 `http://localhost:3000/hacker-news`，点击「开始抓取」按钮。

### Step 2: Monitor Progress

1. 打开浏览器开发者工具 → Network 标签
2. 筛选 `EventStream` 类型请求
3. 应该看到 `/api/trpc` 的 SSE 连接
4. 查看 EventStream 中的进度事件

### Step 3: Verify Database Persistence

```sql
-- 查看进度事件
SELECT type, message, "createdAt"
FROM hn_progress_events
WHERE "jobId" = '<your-job-id>'
ORDER BY "createdAt" ASC;
```

### Step 4: Test Reconnection

1. 在抓取进行中刷新页面
2. 应该看到进度面板自动恢复显示
3. 历史事件从数据库加载
4. 新事件通过 SSE 实时接收

## 5. Testing Redis Failover

### Simulate Redis Down

```bash
# 停止 Redis
docker stop redis

# 观察日志
# 应该看到: "Redis unavailable, falling back to polling"

# 前端仍然能看到进度更新 (通过轮询)
```

### Restore Redis

```bash
# 重启 Redis
docker start redis

# 观察日志
# 应该自动恢复到 Pub/Sub 模式
```

## 6. E2E Testing

运行 E2E 测试：

```bash
# 确保开发服务器运行中
npm run dev

# 运行进度流测试
npx playwright test e2e/realtime-progress.spec.ts

# 查看测试报告
npx playwright show-report
```

### Key Test Scenarios

1. **User Story 1**: 实时查看抓取进度
2. **User Story 2**: 展开/收起详细日志
3. **User Story 3**: 刷新页面后恢复进度
4. **Edge Case**: 取消任务
5. **Performance**: 延迟 <500ms

## 7. Debugging

### Check SSE Connection

```javascript
// 在浏览器控制台
const es = new EventSource('/api/trpc/hackerNews.subscribeProgress?input={"jobId":"xxx"}');
es.onmessage = (e) => console.log('Event:', JSON.parse(e.data));
es.onerror = (e) => console.error('Error:', e);
```

### Check Redis Pub/Sub

```bash
# 监听所有进度频道
redis-cli psubscribe "hn:progress:*"
```

### Check Worker Activity Logs

```bash
# 查看 Activity 执行日志
grep "publishProgress" /tmp/worker.log
```

## 8. Common Issues

### Issue: SSE Connection Fails

**Symptoms**: 前端无法订阅进度流

**Solutions**:
1. 检查 tRPC 版本是否 >= 11
2. 确认 `splitLink` 配置正确
3. 检查 `/api/trpc` 路由是否正常

### Issue: No Progress Events

**Symptoms**: 任务执行但无进度更新

**Solutions**:
1. 检查 Worker 日志是否有 `publishProgress` 调用
2. 验证 Redis 连接正常
3. 确认数据库中有事件记录

### Issue: Events Delayed

**Symptoms**: 进度更新延迟 > 500ms

**Solutions**:
1. 检查 Redis 延迟: `redis-cli --latency`
2. 检查网络带宽
3. 考虑启用 SSE ping keep-alive

## 9. Next Steps

完成本地验证后，进入实现阶段：

```bash
# 运行任务生成
/speckit.tasks
```

按照生成的 `tasks.md` 逐步实现功能。
