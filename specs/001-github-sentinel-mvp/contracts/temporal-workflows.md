# Temporal Workflow Contracts: GitHub Sentinel MVP

**Date**: 2026-01-03
**Feature**: 001-github-sentinel-mvp

## Overview

工作流定义在 `src/temporal/workflows.ts`，活动分布在 Node.js 和 Python Workers。

| Workflow | Task Queue | 说明 |
|----------|------------|------|
| githubSentinelWorkflow | node-queue | 单仓库更新+分析+通知 |
| processDailyUpdates | node-queue | 批量处理每日更新订阅 |
| processWeeklyUpdates | node-queue | 批量处理每周更新订阅 |
| cleanupReports | node-queue | 清理过期报告 |

---

## 1. githubSentinelWorkflow

**Purpose**: 获取单个仓库的更新数据，进行 AI 分析，生成报告并发送通知。

### Signature

```typescript
export async function githubSentinelWorkflow(
  input: GitHubSentinelInput
): Promise<GitHubSentinelOutput>;
```

### Input

```typescript
interface GitHubSentinelInput {
  subscriptionId: string;
  userId: string;
  repoOwner: string;
  repoName: string;
  periodStart: Date;
  periodEnd: Date;
  notifyPref: 'SITE_ONLY' | 'EMAIL_ONLY' | 'BOTH' | 'NONE';
  userEmail: string;
}
```

### Output

```typescript
interface GitHubSentinelOutput {
  success: boolean;
  reportId?: string;
  hasChanges: boolean;
  error?: string;
}
```

### Workflow Steps

```
1. fetchGitHubUpdates (Node Activity)
   ├── Input: { repoOwner, repoName, periodStart, periodEnd }
   ├── Output: { commits, issues, pullRequests, hasChanges }
   └── Timeout: 2 minutes, Retry: 3 times

2. [If hasChanges] saveRepositoryUpdate (Node Activity)
   ├── Input: { subscriptionId, data }
   ├── Output: { repositoryUpdateId }
   └── Timeout: 30 seconds

3. [If hasChanges] analyzeRepoData (Python Activity, python-queue)
   ├── Input: { repoName, commits, issues, pullRequests }
   ├── Output: { title, content, summary }
   └── Timeout: 5 minutes, Retry: 2 times

4. [If hasChanges] saveReport (Node Activity)
   ├── Input: { userId, repositoryUpdateId, title, content, summary }
   ├── Output: { reportId }
   └── Timeout: 30 seconds

5. [If hasChanges && notifyPref != NONE] sendNotifications (Node Activity)
   ├── Input: { userId, reportId, notifyPref, email, repoName }
   ├── Output: { notificationIds }
   └── Timeout: 1 minute
```

### Error Handling

| Error | Behavior |
|-------|----------|
| GitHub API rate limit | 重试 3 次，间隔指数退避 |
| Repo not found/private | 更新订阅状态为 ERROR，结束工作流 |
| AI 分析失败 | 重试 2 次，失败后保存原始数据，标记待重试 |
| 邮件发送失败 | 记录失败状态，不阻塞工作流 |

---

## 2. processDailyUpdates

**Purpose**: 批量处理所有设置为每日更新的订阅。

### Signature

```typescript
export async function processDailyUpdates(): Promise<BatchProcessOutput>;
```

### Output

```typescript
interface BatchProcessOutput {
  totalProcessed: number;
  successCount: number;
  failureCount: number;
  errors: Array<{ subscriptionId: string; error: string }>;
}
```

### Workflow Steps

```
1. getDailySubscriptions (Node Activity)
   ├── Output: Array<SubscriptionInfo>
   └── Timeout: 30 seconds

2. For each subscription (parallel, max 10 concurrent):
   └── executeChildWorkflow(githubSentinelWorkflow, ...)

3. aggregateResults
   └── Collect all child workflow results
```

### Schedule

- **Cron**: `0 2 * * *` (每天 02:00)
- **Schedule ID**: `daily-updates`

---

## 3. processWeeklyUpdates

**Purpose**: 批量处理所有设置为每周更新的订阅。

### Signature

```typescript
export async function processWeeklyUpdates(): Promise<BatchProcessOutput>;
```

### Workflow Steps

与 `processDailyUpdates` 相同，仅查询条件为 `updateCycle = WEEKLY`。

### Schedule

- **Cron**: `0 2 * * 1` (每周一 02:00)
- **Schedule ID**: `weekly-updates`

---

## 4. cleanupReports

**Purpose**: 清理超过 3 个月的历史报告。

### Signature

```typescript
export async function cleanupReports(): Promise<CleanupOutput>;
```

### Output

```typescript
interface CleanupOutput {
  softDeletedCount: number;
  hardDeletedCount: number;
}
```

### Workflow Steps

```
1. softDeleteExpiredReports (Node Activity)
   ├── Mark reports older than 3 months as deleted
   └── Output: { count }

2. hardDeleteOldReports (Node Activity)
   ├── Permanently delete reports soft-deleted > 7 days ago
   └── Output: { count }
```

### Schedule

- **Cron**: `0 3 * * *` (每天 03:00)
- **Schedule ID**: `report-cleanup`

---

## Activity Definitions

### Node.js Activities (node-queue)

```typescript
// src/workers/node/activities/index.ts

export interface NodeActivities {
  // GitHub 数据获取
  fetchGitHubUpdates(input: FetchInput): Promise<FetchOutput>;
  validateRepository(repoUrl: string): Promise<ValidateOutput>;
  searchRepositories(query: string, page: number): Promise<SearchOutput>;

  // 数据库操作
  getDailySubscriptions(): Promise<SubscriptionInfo[]>;
  getWeeklySubscriptions(): Promise<SubscriptionInfo[]>;
  saveRepositoryUpdate(input: SaveUpdateInput): Promise<{ id: string }>;
  saveReport(input: SaveReportInput): Promise<{ id: string }>;
  softDeleteExpiredReports(): Promise<{ count: number }>;
  hardDeleteOldReports(): Promise<{ count: number }>;
  updateSubscriptionStatus(id: string, status: string): Promise<void>;

  // 通知
  sendNotifications(input: NotifyInput): Promise<{ ids: string[] }>;
  sendEmail(input: EmailInput): Promise<void>;
  createSiteNotification(input: SiteNotifyInput): Promise<{ id: string }>;
}
```

### Python Activities (python-queue)

```python
# src/workers/python/activities/__init__.py

@activity.defn
async def analyze_repo_data(input: AnalyzeInput) -> AnalyzeOutput:
    """
    使用 AI 分析仓库变更数据

    Input:
        repo_name: str
        commits: List[CommitData]
        issues: List[IssueData]
        pull_requests: List[PullRequestData]

    Output:
        title: str
        content: str  # Markdown
        summary: str
    """
    pass
```

---

## Shared Types

定义在 `src/temporal/interfaces.ts`，Node 和 Python 共享。

```typescript
// interfaces.ts

export interface CommitData {
  sha: string;
  message: string;
  author: string;
  date: string;
  additions: number;
  deletions: number;
  files: string[];
}

export interface IssueData {
  number: number;
  title: string;
  state: 'open' | 'closed';
  author: string;
  createdAt: string;
  updatedAt: string;
  labels: string[];
  action: 'created' | 'updated' | 'closed' | 'reopened';
}

export interface PullRequestData {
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

export interface FetchOutput {
  commits: CommitData[];
  issues: IssueData[];
  pullRequests: PullRequestData[];
  hasChanges: boolean;
}

export interface AnalyzeInput {
  repoName: string;
  commits: CommitData[];
  issues: IssueData[];
  pullRequests: PullRequestData[];
}

export interface AnalyzeOutput {
  title: string;
  content: string;
  summary: string;
}
```

---

## Retry & Timeout Configuration

| Activity | Timeout | Retries | Backoff |
|----------|---------|---------|---------|
| fetchGitHubUpdates | 2 min | 3 | exponential |
| validateRepository | 30 sec | 2 | exponential |
| searchRepositories | 30 sec | 2 | exponential |
| saveRepositoryUpdate | 30 sec | 2 | fixed |
| saveReport | 30 sec | 2 | fixed |
| analyzeRepoData | 5 min | 2 | fixed |
| sendEmail | 1 min | 3 | exponential |
| createSiteNotification | 30 sec | 2 | fixed |
