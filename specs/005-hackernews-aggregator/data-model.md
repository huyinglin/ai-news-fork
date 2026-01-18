# Data Model: Hacker News 热点新闻聚合器

**Date**: 2026-01-05
**Feature**: 005-hackernews-aggregator

## Entity Relationship Diagram

```
┌─────────────────────┐
│  HNGlobalSettings   │
├─────────────────────┤
│ id                  │
│ fetchFrequency      │
│ lastFetchedAt       │
│ nextScheduledAt     │
│ createdAt           │
│ updatedAt           │
└─────────────────────┘

┌─────────────────────┐       ┌─────────────────────┐
│    HNFetchJob       │ 1───* │   HackerNewsItem    │
├─────────────────────┤       ├─────────────────────┤
│ id                  │       │ id                  │
│ status              │───────│ fetchJobId          │
│ startedAt           │       │ hnStoryId (unique)  │
│ completedAt         │       │ title               │
│ itemCount           │       │ url                 │
│ errorMessage        │       │ content             │
│ triggeredBy         │       │ summary             │
│ createdAt           │       │ hnScore             │
└─────────────────────┘       │ commentCount        │
                              │ author              │
                              │ hnPublishedAt       │
                              │ fetchedAt           │
                              │ hotRank             │
                              │ contentAvailable    │
                              │ createdAt           │
                              │ updatedAt           │
                              └─────────────────────┘
```

## Prisma Schema (Additions)

```prisma
// prisma/schema.prisma - 新增模型

// ============================================
// HNGlobalSettings - 全局 HN 抓取配置
// ============================================
model HNGlobalSettings {
  id              String          @id @default(cuid())
  fetchFrequency  HNFetchFrequency @default(DAILY)
  lastFetchedAt   DateTime?
  nextScheduledAt DateTime?
  createdAt       DateTime        @default(now())
  updatedAt       DateTime        @updatedAt

  @@map("hn_global_settings")
}

enum HNFetchFrequency {
  DAILY       // 每天一次
  EVERY_4H    // 每 4 小时
  EVERY_8H    // 每 8 小时
}

// ============================================
// HNFetchJob - 抓取任务记录
// ============================================
model HNFetchJob {
  id            String        @id @default(cuid())
  status        HNJobStatus   @default(IN_PROGRESS)
  startedAt     DateTime      @default(now())
  completedAt   DateTime?
  itemCount     Int           @default(0)     // 成功抓取的新闻数量
  errorMessage  String?                       // 错误信息（如有）
  triggeredBy   String?                       // 触发者 userId（手动触发时）
  createdAt     DateTime      @default(now())

  // Relations
  items         HackerNewsItem[]

  @@index([status])
  @@index([startedAt])
  @@map("hn_fetch_jobs")
}

enum HNJobStatus {
  IN_PROGRESS   // 进行中
  COMPLETED     // 完成
  FAILED        // 失败
}

// ============================================
// HackerNewsItem - 热点新闻条目
// ============================================
model HackerNewsItem {
  id               String    @id @default(cuid())
  fetchJobId       String?                     // 关联的抓取任务
  hnStoryId        Int       @unique           // HN 故事 ID（唯一标识）
  title            String                      // 新闻标题
  url              String?                     // 原文链接
  content          String?   @db.Text          // 原文内容
  summary          String?   @db.Text          // AI 生成的摘要
  hnScore          Int       @default(0)       // HN 分数
  commentCount     Int       @default(0)       // 评论数
  author           String?                     // 作者
  hnPublishedAt    DateTime                    // HN 发布时间
  fetchedAt        DateTime  @default(now())   // 抓取时间
  hotRank          Int       @default(0)       // 热度排名（LLM 评估）
  contentAvailable Boolean   @default(true)    // 原文是否可用
  createdAt        DateTime  @default(now())
  updatedAt        DateTime  @updatedAt

  // Relations
  fetchJob         HNFetchJob? @relation(fields: [fetchJobId], references: [id], onDelete: SetNull)

  @@index([fetchJobId])
  @@index([hnScore])
  @@index([hotRank])
  @@index([fetchedAt])
  @@index([hnPublishedAt])
  @@map("hacker_news_items")
}
```

## Validation Rules

### HNGlobalSettings
| Field | Rule | Error Message |
|-------|------|---------------|
| fetchFrequency | 枚举值之一 | "无效的抓取频率设置" |

### HNFetchJob
| Field | Rule | Error Message |
|-------|------|---------------|
| status | 枚举值之一 | "无效的任务状态" |
| triggeredBy | 可选，有效的 userId | - |

### HackerNewsItem
| Field | Rule | Error Message |
|-------|------|---------------|
| hnStoryId | 正整数，唯一 | "无效的 HN Story ID" |
| title | 非空，最大 500 字符 | "标题不能为空" |
| url | 可选，有效 URL 格式 | "无效的 URL 格式" |
| summary | 可选，最大 1000 字符 | "摘要过长" |
| hnScore | 非负整数 | - |
| hotRank | 1-50 范围内 | - |

## State Transitions

### HNFetchJob Status
```
                    ┌─────────────────┐
       start()      │   IN_PROGRESS   │
    ──────────────► └────────┬────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
        ▼ success            ▼ error              ▼ timeout
┌───────────────┐    ┌───────────────┐    ┌───────────────┐
│   COMPLETED   │    │    FAILED     │    │    FAILED     │
│               │    │ (with error)  │    │  (timeout)    │
└───────────────┘    └───────────────┘    └───────────────┘
```

### 并发控制
```
用户点击"立即获取"
        │
        ▼
┌─────────────────────────────┐
│  检查是否有 IN_PROGRESS 任务  │
└─────────────┬───────────────┘
              │
    ┌─────────┴─────────┐
    │                   │
    ▼ 有                ▼ 无
┌─────────┐      ┌─────────────┐
│ 提示等待 │      │ 创建新任务   │
└─────────┘      │ 启动 Workflow│
                 └─────────────┘
```

## Query Patterns & Indexes

### Query Patterns
| Query | Index Used | Expected Latency |
|-------|------------|------------------|
| 新闻列表（按热度排序） | `hacker_news_items.hotRank` | <50ms |
| 新闻列表（按时间排序） | `hacker_news_items.fetchedAt` | <50ms |
| 关键词搜索（标题+摘要） | 全文索引 (可选) | <200ms |
| 时间范围筛选 | `hacker_news_items.hnPublishedAt` | <100ms |
| 检查进行中任务 | `hn_fetch_jobs.status` | <10ms |
| 最新抓取任务 | `hn_fetch_jobs.startedAt` | <10ms |
| 根据 HN ID 查询/更新 | `hacker_news_items.hnStoryId` (unique) | <10ms |

### Recommended Additional Indexes

```prisma
// 全文搜索（PostgreSQL）
// 需要手动创建 migration

-- 创建全文搜索索引
CREATE INDEX hacker_news_items_search_idx ON hacker_news_items
USING GIN (to_tsvector('english', title || ' ' || COALESCE(summary, '')));
```

## Data Lifecycle

### 数据保留策略
- HackerNewsItem: 保留 30 天
- HNFetchJob: 保留 7 天（仅任务记录）

### 清理策略
```sql
-- 每日清理（可通过 Temporal Schedule 执行）

-- 删除超过 30 天的新闻
DELETE FROM hacker_news_items
WHERE fetched_at < NOW() - INTERVAL '30 days';

-- 删除超过 7 天的任务记录
DELETE FROM hn_fetch_jobs
WHERE started_at < NOW() - INTERVAL '7 days';
```

## TypeScript Interfaces

```typescript
// src/temporal/interfaces/hackerNews.ts

export interface HNStoryFromAPI {
  id: number;
  type: 'story' | 'job' | 'poll';
  by: string;
  time: number;
  title: string;
  url?: string;
  text?: string;
  score: number;
  descendants: number;
}

export interface ProcessedHNStory {
  hnStoryId: number;
  title: string;
  url: string | null;
  content: string | null;
  summary: string | null;
  hnScore: number;
  commentCount: number;
  author: string;
  hnPublishedAt: Date;
  hotRank: number;
  contentAvailable: boolean;
}

export interface HNFetchJobInput {
  triggeredBy?: string;
}

export interface HNFetchJobResult {
  jobId: string;
  status: 'COMPLETED' | 'FAILED';
  itemCount: number;
  errorMessage?: string;
}

export interface HNSearchFilters {
  keyword?: string;
  startDate?: Date;
  endDate?: Date;
  page?: number;
  pageSize?: number;
}
```
