# Data Model: GitHub Sentinel MVP

**Date**: 2026-01-03
**Feature**: 001-github-sentinel-mvp

## Entity Relationship Diagram

```
┌─────────────┐       ┌──────────────────┐       ┌─────────────────┐
│    User     │ 1───* │   Subscription   │ 1───* │ RepositoryUpdate│
├─────────────┤       ├──────────────────┤       ├─────────────────┤
│ id          │       │ id               │       │ id              │
│ email       │       │ userId           │───────│ subscriptionId  │
│ password    │       │ repoUrl          │       │ fetchedAt       │
│ notifyPref  │       │ repoOwner        │       │ periodStart     │
│ createdAt   │       │ repoName         │       │ periodEnd       │
│ updatedAt   │       │ updateCycle      │       │ commitsJson     │
└─────────────┘       │ lastFetchedAt    │       │ issuesJson      │
      │               │ status           │       │ pullRequestsJson│
      │               │ createdAt        │       │ createdAt       │
      │               │ updatedAt        │       └─────────────────┘
      │               └──────────────────┘               │
      │                                                  │
      │ 1───*  ┌──────────────────┐                     │
      └────────│     Report       │ *───1 ──────────────┘
               ├──────────────────┤
               │ id               │
               │ userId           │
               │ repositoryUpdateId│
               │ title            │
               │ content          │
               │ createdAt        │
               │ deletedAt        │
               └──────────────────┘
                       │
                       │ 1───*
               ┌──────────────────┐
               │   Notification   │
               ├──────────────────┤
               │ id               │
               │ userId           │
               │ reportId         │
               │ type             │
               │ status           │
               │ sentAt           │
               │ createdAt        │
               └──────────────────┘
```

## Prisma Schema

```prisma
// prisma/schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ============================================
// User - 用户实体
// ============================================
model User {
  id            String         @id @default(cuid())
  email         String         @unique
  password      String         // bcrypt hashed
  notifyPref    NotifyPreference @default(BOTH)
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt

  // Relations
  subscriptions Subscription[]
  reports       Report[]
  notifications Notification[]

  @@map("users")
}

enum NotifyPreference {
  SITE_ONLY   // 仅站内通知
  EMAIL_ONLY  // 仅邮件通知
  BOTH        // 两者皆有
  NONE        // 不通知
}

// ============================================
// Subscription - 订阅实体
// ============================================
model Subscription {
  id            String         @id @default(cuid())
  userId        String
  repoUrl       String         // 完整 GitHub URL
  repoOwner     String         // e.g., "facebook"
  repoName      String         // e.g., "react"
  updateCycle   UpdateCycle    @default(WEEKLY)
  lastFetchedAt DateTime?
  status        SubscriptionStatus @default(ACTIVE)
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt

  // Relations
  user          User           @relation(fields: [userId], references: [id], onDelete: Cascade)
  updates       RepositoryUpdate[]

  // Constraints
  @@unique([userId, repoUrl])  // 防止重复订阅
  @@index([userId])
  @@index([updateCycle, status])
  @@map("subscriptions")
}

enum UpdateCycle {
  DAILY
  WEEKLY
}

enum SubscriptionStatus {
  ACTIVE      // 正常
  PAUSED      // 暂停
  ERROR       // 仓库不可访问
}

// ============================================
// RepositoryUpdate - 仓库更新数据
// ============================================
model RepositoryUpdate {
  id              String       @id @default(cuid())
  subscriptionId  String
  fetchedAt       DateTime     @default(now())
  periodStart     DateTime     // 更新周期开始时间
  periodEnd       DateTime     // 更新周期结束时间
  commitsJson     Json         // 提交记录 JSON
  issuesJson      Json         // Issue 变更 JSON
  pullRequestsJson Json        // PR 变更 JSON
  hasChanges      Boolean      @default(false)
  createdAt       DateTime     @default(now())

  // Relations
  subscription    Subscription @relation(fields: [subscriptionId], references: [id], onDelete: Cascade)
  reports         Report[]

  @@index([subscriptionId])
  @@index([fetchedAt])
  @@map("repository_updates")
}

// ============================================
// Report - AI 生成的分析报告
// ============================================
model Report {
  id                  String           @id @default(cuid())
  userId              String
  repositoryUpdateId  String?
  title               String           // 报告标题
  content             String           @db.Text // 报告内容 (Markdown)
  summary             String?          // 简短摘要
  createdAt           DateTime         @default(now())
  deletedAt           DateTime?        // 软删除标记

  // Relations
  user                User             @relation(fields: [userId], references: [id], onDelete: Cascade)
  repositoryUpdate    RepositoryUpdate? @relation(fields: [repositoryUpdateId], references: [id], onDelete: SetNull)
  notifications       Notification[]

  @@index([userId])
  @@index([createdAt])
  @@index([deletedAt])
  @@map("reports")
}

// ============================================
// Notification - 通知记录
// ============================================
model Notification {
  id        String             @id @default(cuid())
  userId    String
  reportId  String
  type      NotificationType
  status    NotificationStatus @default(PENDING)
  sentAt    DateTime?
  error     String?            // 发送失败原因
  createdAt DateTime           @default(now())

  // Relations
  user      User               @relation(fields: [userId], references: [id], onDelete: Cascade)
  report    Report             @relation(fields: [reportId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([status])
  @@map("notifications")
}

enum NotificationType {
  SITE    // 站内通知
  EMAIL   // 邮件通知
}

enum NotificationStatus {
  PENDING  // 待发送
  SENT     // 已发送
  FAILED   // 发送失败
  READ     // 已读 (站内通知)
}
```

## Validation Rules

### User
| Field | Rule | Error Message |
|-------|------|---------------|
| email | 有效邮箱格式，最大 255 字符 | "请输入有效的邮箱地址" |
| password | 最少 8 字符，包含字母和数字 | "密码至少8位，需包含字母和数字" |

### Subscription
| Field | Rule | Error Message |
|-------|------|---------------|
| repoUrl | 有效 GitHub 仓库 URL 格式 | "请输入有效的 GitHub 仓库地址" |
| repoUrl | 仓库必须是公开且存在 | "仓库不存在或非公开仓库" |
| unique | 同一用户不能重复订阅 | "该仓库已在订阅列表中" |

### Report
| Field | Rule | Error Message |
|-------|------|---------------|
| title | 最大 200 字符 | "标题过长" |
| content | 非空 | "报告内容不能为空" |

## State Transitions

### Subscription Status
```
                    ┌─────────────────┐
                    │     ACTIVE      │
                    └────────┬────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
        ▼                    ▼                    ▼
┌───────────────┐    ┌───────────────┐    ┌───────────────┐
│    PAUSED     │    │     ERROR     │    │   (deleted)   │
│  (user action)│    │ (repo gone)   │    │               │
└───────┬───────┘    └───────┬───────┘    └───────────────┘
        │                    │
        └────────────────────┘
                    │
                    ▼
            (resume/retry)
                    │
                    ▼
             ┌──────────┐
             │  ACTIVE  │
             └──────────┘
```

### Notification Status
```
┌─────────┐     send()     ┌──────────┐
│ PENDING │ ─────────────► │   SENT   │
└────┬────┘                └────┬─────┘
     │                          │
     │ error                    │ read (SITE only)
     ▼                          ▼
┌─────────┐                ┌──────────┐
│ FAILED  │                │   READ   │
└─────────┘                └──────────┘
```

## JSON Field Structures

### commitsJson
```typescript
interface CommitData {
  sha: string;
  message: string;
  author: string;
  date: string;
  additions: number;
  deletions: number;
  files: string[];
}

// commitsJson: CommitData[]
```

### issuesJson
```typescript
interface IssueData {
  number: number;
  title: string;
  state: 'open' | 'closed';
  author: string;
  createdAt: string;
  updatedAt: string;
  labels: string[];
  action: 'created' | 'updated' | 'closed' | 'reopened';
}

// issuesJson: IssueData[]
```

### pullRequestsJson
```typescript
interface PullRequestData {
  number: number;
  title: string;
  state: 'open' | 'closed' | 'merged';
  author: string;
  createdAt: string;
  mergedAt?: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  action: 'created' | 'updated' | 'merged' | 'closed';
}

// pullRequestsJson: PullRequestData[]
```

## Indexes & Performance

### Query Patterns
| Query | Index Used | Expected Latency |
|-------|------------|------------------|
| 用户订阅列表 | `subscriptions.userId` | <50ms |
| 待更新订阅 (daily/weekly) | `subscriptions.updateCycle, status` | <100ms |
| 用户报告列表 | `reports.userId, createdAt` | <50ms |
| 待发送通知 | `notifications.status` | <50ms |
| 报告清理 (3个月) | `reports.createdAt, deletedAt` | <1s |

### Recommended Indexes (已在 Schema 中定义)
- `users.email` (unique)
- `subscriptions.userId`
- `subscriptions.updateCycle, status` (composite)
- `repository_updates.subscriptionId`
- `repository_updates.fetchedAt`
- `reports.userId`
- `reports.createdAt`
- `reports.deletedAt`
- `notifications.userId`
- `notifications.status`
