# YouTube 同步与处理系统重构设计

> 创建日期: 2026-01-18
> 状态: 已批准

## 1. 背景与问题

### 1.1 当前问题

1. **lastSyncAt 更新逻辑 Bug**: 只有当频道有新视频时才更新 `lastSyncAt`，导致用户看到"上次同步时间是两天前"，即使同步任务每天都在执行。

2. **自动解析未正确触发**: 同步后的视频处理流程存在问题。

3. **缺乏可观测性**: 没有详细的日志记录，无法快速定位问题。

### 1.2 需求目标

1. 修复定时同步逻辑，确保 `lastSyncAt` 正确更新
2. 实现可靠的视频自动解析，支持数百个视频并发处理
3. 自适应并发控制，根据 API 响应动态调整
4. 完善的日志系统，支持全链路追踪
5. 全局通知系统，及时告知用户处理状态

---

## 2. 架构设计

### 2.1 整体架构

```
┌─────────────────────────────────────────────────────────────────┐
│  定时触发 (Temporal Schedule)                                    │
│  └─ youtube-daily-sync (每天 04:00 Asia/Shanghai)               │
└─────────────────────────────────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│  同步阶段 (youtubeDailySyncWorkflow)                             │
│  ├─ 遍历所有活跃频道                                             │
│  ├─ 调用 YouTube API 获取新视频                                  │
│  ├─ 保存视频到数据库                                             │
│  ├─ 记录同步日志 (SyncLog)                                       │
│  └─ 触发处理阶段                                                 │
└─────────────────────────────────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│  处理阶段 (youtubeQueueProcessorWorkflow)                        │
│  ├─ 自适应并发控制器                                             │
│  ├─ 速率限制器 (DashScope TPM/RPM)                               │
│  ├─ 启动子工作流处理每个视频                                      │
│  └─ 记录处理日志 (ProcessingLog)                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 关键修复

**lastSyncAt 更新逻辑修复**：

```typescript
// 修改前：只有有新视频才更新
if (videos.length > 0) {
  await youtubeActivities.saveChannelVideos(videos);
  // lastSyncAt 在 saveChannelVideos 中更新
}

// 修改后：无论是否有新视频，都更新 lastSyncAt
const videos = await youtubeActivities.fetchChannelVideosWithFilter(...);
await youtubeActivities.updateChannelSyncTime(channel.channelId);  // 新增
if (videos.length > 0) {
  await youtubeActivities.saveChannelVideos(videos);
}
```

---

## 3. 自适应并发控制器

### 3.1 配置参数

```typescript
interface AdaptiveConcurrencyConfig {
  initial: 30,           // 初始并发
  min: 20,               // 最小并发
  max: 200,              // 最大并发

  scaleUpThreshold: 10,  // 连续成功 10 次后扩容
  scaleUpStep: 10,       // 每次扩容 +10
  latencyThresholdMs: 3000,  // 平均延迟阈值 3秒
}
```

### 3.2 调整规则

- **扩容条件**: 连续 10 次成功 + 平均延迟 < 2秒 → 并发 +10
- **缩容条件**: 错误率 > 20% 或 平均延迟 > 5秒 → 并发 /2
- **速率限制触发**: 收到 429 错误 → 立即降到最小并发，等待 60 秒

### 3.3 速率限制估算

| 并发数 | 每视频 API 调用 | 预估 RPM | 适用场景 |
|--------|----------------|----------|----------|
| 30 | 3次 (翻译+摘要+热点) | ~90 | 保守启动 |
| 100 | 3次 | ~300 | 稳定运行 |
| 200 | 3次 | ~600 | 峰值处理 |

---

## 4. 数据模型

### 4.1 新增模型

```prisma
// 同步批次日志
model YouTubeSyncLog {
  id              String   @id @default(cuid())

  syncType        String   // "scheduled" | "manual"
  status          String   // "running" | "completed" | "failed"

  totalChannels   Int      @default(0)
  successChannels Int      @default(0)
  failedChannels  Int      @default(0)
  newVideosFound  Int      @default(0)

  startedAt       DateTime @default(now())
  completedAt     DateTime?

  channelLogs     YouTubeSyncChannelLog[]
  processingBatch YouTubeProcessingBatch?

  @@map("youtube_sync_logs")
}

// 单个频道同步日志
model YouTubeSyncChannelLog {
  id            String   @id @default(cuid())
  syncLogId     String
  channelId     String
  channelName   String

  status        String   // "success" | "failed" | "skipped"
  videosFound   Int      @default(0)
  errorMessage  String?

  duration      Int      // 毫秒
  createdAt     DateTime @default(now())

  syncLog       YouTubeSyncLog @relation(fields: [syncLogId], references: [id], onDelete: Cascade)

  @@map("youtube_sync_channel_logs")
}

// LLM 调用日志
model YouTubeLLMCallLog {
  id              String   @id @default(cuid())

  videoId         String
  jobId           String
  batchId         String?

  step            String   // "translating" | "summarizing" | "extracting_hotspots"
  model           String   // "qwen-plus" | "qwen-turbo" | "qwen-long-latest"
  provider        String   // "dashscope"

  inputTokens     Int
  outputTokens    Int
  totalTokens     Int
  estimatedCost   Float    // CNY

  latencyMs       Int
  success         Boolean
  errorMessage    String?

  createdAt       DateTime @default(now())

  video           YouTubeVideo @relation(fields: [videoId], references: [id], onDelete: Cascade)

  @@index([videoId])
  @@index([batchId])
  @@index([createdAt])
  @@map("youtube_llm_call_logs")
}

// 系统通知
model SystemNotification {
  id          String   @id @default(cuid())

  type        String   // "success" | "warning" | "error" | "info"
  title       String
  message     String

  source      String   // "youtube_sync" | "youtube_process" | "system"
  sourceId    String?
  actionUrl   String?

  isRead      Boolean  @default(false)
  isDismissed Boolean  @default(false)

  createdAt   DateTime @default(now())
  expiresAt   DateTime?

  @@index([isRead, createdAt])
  @@map("system_notifications")
}
```

### 4.2 扩展现有模型

```prisma
// YouTubeProcessingBatch 增加字段
model YouTubeProcessingBatch {
  // ... 现有字段 ...

  syncLogId           String?  @unique
  syncLog             YouTubeSyncLog? @relation(fields: [syncLogId], references: [id])

  currentConcurrency  Int @default(30)
  peakConcurrency     Int @default(0)

  retryCount          Int @default(0)
  rateLimitHits       Int @default(0)

  totalInputTokens    Int @default(0)
  totalOutputTokens   Int @default(0)
}

// YouTubeVideoJob 增加 Token 统计
model YouTubeVideoJob {
  // ... 现有字段 ...

  totalInputTokens   Int @default(0)
  totalOutputTokens  Int @default(0)
  totalTokens        Int @default(0)
  estimatedCost      Float @default(0)
  llmCallCount       Int @default(0)
}
```

### 4.3 日志层级结构

```
SyncLog (同步批次)
├── channelLogs[] (每个频道的同步结果)
└── ProcessingBatch (处理批次)
    └── videos[] → YouTubeProcessingQueue
        └── job → YouTubeVideoJob
            ├── events[] → YouTubeJobEvent (每个步骤)
            └── llmCalls[] → YouTubeLLMCallLog (每次 LLM 调用)
```

---

## 5. 日志页面 UI

### 5.1 页面路由

```
/youtube/logs          - 批次列表（主页面）
/youtube/logs/[id]     - 批次详情（可选）
```

### 5.2 批次列表视图

```
┌─────────────────────────────────────────────────────────────────┐
│  YouTube 处理日志                              [刷新] [筛选 ▼]  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ● 2024-01-18 04:00  定时同步                          [展开 ▼]│
│    状态: ✅ 完成  |  频道: 12/12  |  视频: 45 个  |  ¥12.35    │
│                                                                 │
│  ● 2024-01-17 04:00  定时同步                          [展开 ▼]│
│    状态: ⚠️ 部分失败  |  频道: 11/12  |  视频: 38 个  |  ¥9.80 │
│                                                                 │
│  ○ 2024-01-16 15:30  手动触发                          [展开 ▼]│
│    状态: ❌ 失败  |  频道: 0/12  |  错误: API 配额超限          │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 5.3 展开后的批次详情

```
┌─────────────────────────────────────────────────────────────────┐
│  ▼ 2024-01-18 04:00  定时同步                                   │
├─────────────────────────────────────────────────────────────────┤
│  📊 同步阶段 (耗时 45s)                                         │
│  ├── ✅ Matthew Berman    3 个新视频                            │
│  ├── ✅ Lex Fridman       0 个新视频                            │
│  ├── ✅ AI Explained      1 个新视频                            │
│  └── ... (点击展开全部 12 个频道)                               │
│                                                                 │
│  🎬 处理阶段 (耗时 12分钟)                          并发: 30→85 │
│  ├── ✅ MIT Researchers DESTROY...   28,450 tokens  ¥0.28  1.2s│
│  │   └── [翻译 ✓] [摘要 ✓] [热点 ✓]                            │
│  ├── ✅ New Claude Features...       32,100 tokens  ¥0.32  1.5s│
│  │   └── [翻译 ✓] [摘要 ✓] [热点 ✓]                            │
│  ├── ❌ Long Video About AI...       失败: 视频超过时长限制     │
│  │   └── [重试]                                                 │
│  └── ... (点击展开全部 45 个视频)                               │
│                                                                 │
│  📈 统计: 1,234,567 tokens | ¥12.35 | 峰值并发 85 | 限流 2 次   │
└─────────────────────────────────────────────────────────────────┘
```

### 5.4 单视频详情

```
┌─────────────────────────────────────────────────────────────────┐
│  🎬 MIT Researchers DESTROY the Context Window Limit            │
├─────────────────────────────────────────────────────────────────┤
│  步骤                    状态    耗时    Tokens    模型         │
│  ──────────────────────────────────────────────────────────────│
│  1. 获取字幕             ✅      0.8s    -         YouTube API  │
│  2. 翻译为中文           ✅      1.2s    15,200    qwen-plus    │
│  3. 生成摘要             ✅      0.8s    8,500     qwen-plus    │
│  4. 提取热点             ✅      0.6s    4,750     qwen-plus    │
│  5. 保存结果             ✅      0.1s    -         Database     │
│  ──────────────────────────────────────────────────────────────│
│  总计                            3.5s    28,450    ¥0.28        │
└─────────────────────────────────────────────────────────────────┘
```

---

## 6. 全局通知系统

### 6.1 通知触发场景

| 场景 | 通知类型 | 消息示例 |
|------|----------|----------|
| 同步完成（全部成功） | `success` | "YouTube 同步完成：12 个频道，发现 5 个新视频" |
| 同步完成（部分失败） | `warning` | "YouTube 同步完成：11/12 频道成功，1 个失败" |
| 同步失败 | `error` | "YouTube 同步失败：API 配额超限" |
| 处理完成（全部成功） | `success` | "视频处理完成：45 个视频，消耗 ¥12.35" |
| 处理完成（部分失败） | `warning` | "视频处理完成：42/45 成功，3 个失败 [查看详情]" |
| 速率限制触发 | `warning` | "检测到 API 限流，已自动降低并发" |
| 预算超限 | `error` | "已达到每日预算上限 ¥50，处理已暂停" |

### 6.2 通知展示

- Toast 弹窗（右上角）
- 成功/警告：5 秒后自动消失
- 错误：需手动关闭
- 点击可跳转到详情页

---

## 7. 错误分类与重试策略

### 7.1 错误分类

```typescript
// 可恢复错误（自动重试）
const RECOVERABLE_ERRORS = [
  'NETWORK_TIMEOUT',        // 网络超时
  'RATE_LIMIT_EXCEEDED',    // API 速率限制
  'SERVICE_UNAVAILABLE',    // 服务暂时不可用 (503)
  'TEMPORARY_FAILURE',      // 临时失败
];

// 不可恢复错误（直接失败）
const NON_RECOVERABLE_ERRORS = [
  'VIDEO_NOT_FOUND',        // 视频不存在/已删除
  'VIDEO_PRIVATE',          // 视频已设为私有
  'VIDEO_TOO_LONG',         // 超过时长限制
  'NO_TRANSCRIPT',          // 无字幕且配置跳过
  'QUOTA_EXCEEDED',         // 配额用尽（非速率限制）
  'INVALID_API_KEY',        // API 密钥无效
  'BUDGET_EXCEEDED',        // 预算超限
];
```

### 7.2 重试策略

```typescript
const RETRY_CONFIG = {
  maxAttempts: 3,

  backoff: {
    initial: 60_000,    // 1 分钟
    multiplier: 2,      // 1min → 2min → 4min
    maxDelay: 300_000,  // 最大 5 分钟
  },

  rateLimitBackoff: 60_000,  // 速率限制固定等待 60 秒
};
```

---

## 8. 文件清单

### 8.1 新增文件

| 文件 | 说明 |
|------|------|
| `prisma/migrations/xxx_youtube_logs.sql` | 日志相关表迁移 |
| `src/lib/adaptive-concurrency.ts` | 自适应并发控制器 |
| `src/lib/error-classifier.ts` | 错误分类器 |
| `src/app/youtube/logs/page.tsx` | 日志列表页面 |
| `src/components/youtube/SyncLogList.tsx` | 批次列表组件 |
| `src/components/youtube/BatchDetail.tsx` | 批次详情组件 |
| `src/components/youtube/VideoProcessLog.tsx` | 视频处理日志组件 |
| `src/components/NotificationProvider.tsx` | 全局通知 Provider |
| `src/components/NotificationToast.tsx` | Toast 通知组件 |
| `src/server/api/routers/notification.ts` | 通知 tRPC 路由 |

### 8.2 修改文件

| 文件 | 修改内容 |
|------|----------|
| `prisma/schema.prisma` | 新增 4 个模型，扩展 2 个模型 |
| `src/temporal/workflows/youtube-daily-sync.ts` | 修复 lastSyncAt，记录同步日志 |
| `src/temporal/workflows/youtube-queue-processor.ts` | 集成自适应并发，记录处理日志 |
| `src/workers/node/activities/youtube.ts` | 新增日志活动，Token 追踪 |
| `src/workers/python/activities/*.py` | 返回 Token 消耗信息 |
| `src/app/layout.tsx` | 集成 NotificationProvider |
| `src/app/youtube/page.tsx` | 添加日志页面入口链接 |

---

## 9. 实施计划

### 阶段 1: 基础修复
- 修复 lastSyncAt 更新逻辑
- 验证定时同步正常工作

### 阶段 2: 数据模型
- 新增 Prisma 模型
- 运行数据库迁移

### 阶段 3: 核心功能
- 实现自适应并发控制器
- 实现错误分类器
- 修改队列处理器集成

### 阶段 4: 日志记录
- 修改 workflow 记录日志
- 修改 activities 返回 Token 信息
- 新增日志相关活动函数

### 阶段 5: 前端页面
- 实现日志页面
- 实现通知系统

### 阶段 6: 测试验证
- 手动触发完整流程
- 验证日志和通知

---

## 10. 参考资料

- [阿里云百炼限流文档](https://help.aliyun.com/zh/model-studio/rate-limit)
- 项目使用的模型: qwen-plus, qwen-turbo, qwen-long-latest, deepseek-v3.2
