# YouTube 同步与处理系统重构实施计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 实现完整的 YouTube 视频同步和批量处理系统，包含自适应并发控制、详细日志记录和全局通知功能。

**Architecture:** 基于 Temporal 工作流的分层架构。同步阶段获取视频并记录日志，处理阶段使用自适应并发控制器批量处理视频。日志系统提供完整链路追踪，通知系统通过 SSE 实时推送状态。

**Tech Stack:** Next.js 16 (App Router), tRPC, Prisma, Temporal.io, Redis (SSE), Tailwind CSS, shadcn/ui

---

## Phase 1: Fix lastSyncAt Bug (基础修复)

### Task 1.1: Add updateChannelSyncTime Activity

**Files:**
- Modify: `src/workers/node/activities/youtube.ts`
- Modify: `src/temporal/shared/activity-proxies.ts`

**Step 1: Add the activity function**

Add to `src/workers/node/activities/youtube.ts` (after `saveChannelVideos` function):

```typescript
/**
 * Update channel's lastSyncAt timestamp
 * Called regardless of whether new videos were found
 */
export async function updateChannelSyncTime(channelId: string): Promise<void> {
  await db.youTubeChannel.update({
    where: { channelId },
    data: { lastSyncAt: new Date() },
  });
  console.info(`[YouTube] Updated lastSyncAt for channel ${channelId}`);
}
```

**Step 2: Export from activities index**

Ensure the function is exported from `src/workers/node/activities/index.ts`.

**Step 3: Add to activity proxy**

In `src/temporal/shared/activity-proxies.ts`, add to `YouTubeActivities` interface and proxy:

```typescript
// In YouTubeActivities interface
updateChannelSyncTime: (channelId: string) => Promise<void>;
```

**Step 4: Commit**

```bash
git add src/workers/node/activities/youtube.ts src/temporal/shared/activity-proxies.ts
git commit -m "feat(youtube): add updateChannelSyncTime activity"
```

### Task 1.2: Fix Daily Sync Workflow

**Files:**
- Modify: `src/temporal/workflows/youtube-daily-sync.ts`

**Step 1: Update the sync loop**

Modify the channel sync loop in `youtubeDailySyncWorkflow`:

```typescript
for (const channel of channels) {
  try {
    let videos: Array<{...}>;

    if (!channel.lastSyncAt) {
      videos = await youtubeActivities.fetchChannelVideosInitial(
        channel.channelId,
        50
      );
    } else {
      videos = await youtubeActivities.fetchChannelVideosWithFilter(
        channel.channelId,
        todayStart
      );
    }

    // CRITICAL FIX: Always update lastSyncAt, regardless of video count
    await youtubeActivities.updateChannelSyncTime(channel.channelId);

    if (videos.length > 0) {
      const result = await youtubeActivities.saveChannelVideos(videos);
      totalNewVideos += result.savedCount;
      allSavedVideoIds.push(...result.savedVideoIds);
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    errors.push(`Channel ${channel.channelName}: ${errorMessage}`);
  }
}
```

**Step 2: Run typecheck**

Run: `bun run typecheck`
Expected: No errors

**Step 3: Commit**

```bash
git add src/temporal/workflows/youtube-daily-sync.ts
git commit -m "fix(youtube): update lastSyncAt regardless of new videos"
```

---

## Phase 2: Database Schema Updates (数据模型)

### Task 2.1: Add Sync Log Models

**Files:**
- Modify: `prisma/schema.prisma`

**Step 1: Add YouTubeSyncLog model**

Add after `YouTubeProcessingBatch` model:

```prisma
// ============================================
// YouTubeSyncLog - 同步批次日志
// ============================================
model YouTubeSyncLog {
  id              String   @id @default(cuid())

  syncType        String   // "scheduled" | "manual"
  status          String   @default("running") // "running" | "completed" | "failed"

  totalChannels   Int      @default(0)
  successChannels Int      @default(0)
  failedChannels  Int      @default(0)
  newVideosFound  Int      @default(0)

  startedAt       DateTime @default(now())
  completedAt     DateTime?

  // Relations
  channelLogs     YouTubeSyncChannelLog[]
  processingBatch YouTubeProcessingBatch?

  @@index([status, startedAt(sort: Desc)])
  @@map("youtube_sync_logs")
}

// ============================================
// YouTubeSyncChannelLog - 单个频道同步日志
// ============================================
model YouTubeSyncChannelLog {
  id            String   @id @default(cuid())
  syncLogId     String
  channelId     String
  channelName   String

  status        String   // "success" | "failed" | "skipped"
  videosFound   Int      @default(0)
  errorMessage  String?  @db.Text

  durationMs    Int      // 毫秒
  createdAt     DateTime @default(now())

  syncLog       YouTubeSyncLog @relation(fields: [syncLogId], references: [id], onDelete: Cascade)

  @@index([syncLogId])
  @@map("youtube_sync_channel_logs")
}
```

**Step 2: Add YouTubeLLMCallLog model**

```prisma
// ============================================
// YouTubeLLMCallLog - LLM 调用日志
// ============================================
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
  errorMessage    String?  @db.Text

  createdAt       DateTime @default(now())

  video           YouTubeVideo @relation(fields: [videoId], references: [id], onDelete: Cascade)

  @@index([videoId])
  @@index([batchId])
  @@index([createdAt(sort: Desc)])
  @@map("youtube_llm_call_logs")
}
```

**Step 3: Add SystemNotification model**

```prisma
// ============================================
// SystemNotification - 系统通知
// ============================================
model SystemNotification {
  id          String   @id @default(cuid())

  type        String   // "success" | "warning" | "error" | "info"
  title       String
  message     String   @db.Text

  source      String   // "youtube_sync" | "youtube_process" | "system"
  sourceId    String?
  actionUrl   String?

  isRead      Boolean  @default(false)
  isDismissed Boolean  @default(false)

  createdAt   DateTime @default(now())
  expiresAt   DateTime?

  @@index([isRead, isDismissed, createdAt(sort: Desc)])
  @@map("system_notifications")
}
```

**Step 4: Commit schema changes**

```bash
git add prisma/schema.prisma
git commit -m "feat(prisma): add sync logs and notification models"
```

### Task 2.2: Extend Existing Models

**Files:**
- Modify: `prisma/schema.prisma`

**Step 1: Extend YouTubeProcessingBatch**

Add new fields to `YouTubeProcessingBatch`:

```prisma
model YouTubeProcessingBatch {
  // ... existing fields ...

  // Link to sync log
  syncLogId           String?  @unique
  syncLog             YouTubeSyncLog? @relation(fields: [syncLogId], references: [id])

  // Adaptive concurrency tracking
  currentConcurrency  Int @default(30)
  peakConcurrency     Int @default(0)

  // Retry and rate limit tracking
  retryCount          Int @default(0)
  rateLimitHits       Int @default(0)

  // Token tracking
  totalInputTokens    Int @default(0)
  totalOutputTokens   Int @default(0)
}
```

**Step 2: Extend YouTubeVideoJob**

Add token tracking fields to `YouTubeVideoJob`:

```prisma
model YouTubeVideoJob {
  // ... existing fields ...

  // Token tracking
  totalInputTokens   Int @default(0)
  totalOutputTokens  Int @default(0)
  totalTokens        Int @default(0)
  estimatedCost      Float @default(0)
  llmCallCount       Int @default(0)
}
```

**Step 3: Add relation to YouTubeVideo**

Add to `YouTubeVideo` model:

```prisma
model YouTubeVideo {
  // ... existing fields ...

  // LLM call logs
  llmCallLogs YouTubeLLMCallLog[]
}
```

**Step 4: Commit**

```bash
git add prisma/schema.prisma
git commit -m "feat(prisma): extend batch and job models with tracking fields"
```

### Task 2.3: Run Database Migration

**Step 1: Push schema changes**

Run: `bunx prisma db push`
Expected: Schema synchronized successfully

**Step 2: Generate Prisma client**

Run: `bunx prisma generate`
Expected: Prisma Client generated

**Step 3: Verify with Prisma Studio**

Run: `bunx prisma studio`
Verify: New tables visible (youtube_sync_logs, youtube_sync_channel_logs, youtube_llm_call_logs, system_notifications)

---

## Phase 3: Core Libraries (核心功能)

### Task 3.1: Create Error Classifier

**Files:**
- Create: `src/lib/youtube/error-classifier.ts`

**Step 1: Create the file**

```typescript
/**
 * YouTube Processing Error Classifier
 * Classifies errors as recoverable or non-recoverable for retry logic
 */

// Recoverable errors (automatic retry)
const RECOVERABLE_PATTERNS = [
  /network.*timeout/i,
  /ECONNRESET/i,
  /ETIMEDOUT/i,
  /rate.*limit/i,
  /429/,
  /503/,
  /service.*unavailable/i,
  /temporary.*failure/i,
  /ENOTFOUND/i,
  /socket.*hang.*up/i,
];

// Non-recoverable errors (fail immediately)
const NON_RECOVERABLE_PATTERNS = [
  /video.*not.*found/i,
  /video.*private/i,
  /video.*unavailable/i,
  /video.*too.*long/i,
  /no.*transcript/i,
  /quota.*exceeded/i,
  /invalid.*api.*key/i,
  /budget.*exceeded/i,
  /authentication.*failed/i,
  /permission.*denied/i,
];

export type ErrorCategory =
  | 'NETWORK_TIMEOUT'
  | 'RATE_LIMIT_EXCEEDED'
  | 'SERVICE_UNAVAILABLE'
  | 'TEMPORARY_FAILURE'
  | 'VIDEO_NOT_FOUND'
  | 'VIDEO_PRIVATE'
  | 'VIDEO_TOO_LONG'
  | 'NO_TRANSCRIPT'
  | 'QUOTA_EXCEEDED'
  | 'INVALID_API_KEY'
  | 'BUDGET_EXCEEDED'
  | 'UNKNOWN';

export interface ClassifiedError {
  category: ErrorCategory;
  isRecoverable: boolean;
  originalMessage: string;
  suggestedAction: 'retry' | 'skip' | 'alert';
  retryDelayMs?: number;
}

/**
 * Classify an error for retry decisions
 */
export function classifyError(error: unknown): ClassifiedError {
  const message = error instanceof Error ? error.message : String(error);

  // Check non-recoverable first (more specific)
  for (const pattern of NON_RECOVERABLE_PATTERNS) {
    if (pattern.test(message)) {
      return {
        category: getCategoryFromPattern(pattern, message),
        isRecoverable: false,
        originalMessage: message,
        suggestedAction: 'skip',
      };
    }
  }

  // Check recoverable patterns
  for (const pattern of RECOVERABLE_PATTERNS) {
    if (pattern.test(message)) {
      const category = getCategoryFromPattern(pattern, message);
      return {
        category,
        isRecoverable: true,
        originalMessage: message,
        suggestedAction: 'retry',
        retryDelayMs: category === 'RATE_LIMIT_EXCEEDED' ? 60_000 : getBackoffDelay(1),
      };
    }
  }

  // Unknown error - treat as potentially recoverable for first attempt
  return {
    category: 'UNKNOWN',
    isRecoverable: true,
    originalMessage: message,
    suggestedAction: 'retry',
    retryDelayMs: getBackoffDelay(1),
  };
}

function getCategoryFromPattern(pattern: RegExp, message: string): ErrorCategory {
  const patternStr = pattern.source.toLowerCase();

  if (patternStr.includes('timeout') || patternStr.includes('econnreset')) return 'NETWORK_TIMEOUT';
  if (patternStr.includes('rate') || patternStr.includes('429')) return 'RATE_LIMIT_EXCEEDED';
  if (patternStr.includes('503') || patternStr.includes('unavailable')) return 'SERVICE_UNAVAILABLE';
  if (patternStr.includes('temporary')) return 'TEMPORARY_FAILURE';
  if (patternStr.includes('not.*found')) return 'VIDEO_NOT_FOUND';
  if (patternStr.includes('private')) return 'VIDEO_PRIVATE';
  if (patternStr.includes('too.*long')) return 'VIDEO_TOO_LONG';
  if (patternStr.includes('transcript')) return 'NO_TRANSCRIPT';
  if (patternStr.includes('quota')) return 'QUOTA_EXCEEDED';
  if (patternStr.includes('api.*key') || patternStr.includes('authentication')) return 'INVALID_API_KEY';
  if (patternStr.includes('budget')) return 'BUDGET_EXCEEDED';

  return 'UNKNOWN';
}

/**
 * Calculate exponential backoff delay
 */
export function getBackoffDelay(attemptCount: number): number {
  const baseDelay = 60_000; // 1 minute
  const maxDelay = 300_000; // 5 minutes
  const multiplier = 2;

  const delay = baseDelay * Math.pow(multiplier, attemptCount - 1);
  return Math.min(delay, maxDelay);
}

/**
 * Check if error should trigger notification
 */
export function shouldNotify(error: ClassifiedError): boolean {
  const alertCategories: ErrorCategory[] = [
    'QUOTA_EXCEEDED',
    'INVALID_API_KEY',
    'BUDGET_EXCEEDED',
  ];
  return alertCategories.includes(error.category);
}
```

**Step 2: Commit**

```bash
git add src/lib/youtube/error-classifier.ts
git commit -m "feat(youtube): add error classifier for retry logic"
```

### Task 3.2: Create Adaptive Concurrency Controller

**Files:**
- Create: `src/lib/youtube/adaptive-concurrency.ts`

**Step 1: Create the file**

```typescript
/**
 * Adaptive Concurrency Controller
 * Dynamically adjusts concurrency based on API response metrics
 */

export interface ConcurrencyConfig {
  initial: number;
  min: number;
  max: number;
  scaleUpThreshold: number;   // Consecutive successes to trigger scale up
  scaleUpStep: number;        // How much to increase on scale up
  latencyThresholdMs: number; // Target latency threshold
}

export const DEFAULT_CONFIG: ConcurrencyConfig = {
  initial: 30,
  min: 20,
  max: 200,
  scaleUpThreshold: 10,
  scaleUpStep: 10,
  latencyThresholdMs: 3000,
};

export interface ConcurrencyMetrics {
  currentConcurrency: number;
  consecutiveSuccesses: number;
  consecutiveFailures: number;
  recentLatencies: number[];
  totalRequests: number;
  successCount: number;
  failureCount: number;
  rateLimitHits: number;
  peakConcurrency: number;
}

export class AdaptiveConcurrencyController {
  private config: ConcurrencyConfig;
  private metrics: ConcurrencyMetrics;
  private lastAdjustmentTime: number = Date.now();
  private readonly adjustmentCooldownMs = 10_000; // 10 seconds between adjustments

  constructor(config: Partial<ConcurrencyConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.metrics = {
      currentConcurrency: this.config.initial,
      consecutiveSuccesses: 0,
      consecutiveFailures: 0,
      recentLatencies: [],
      totalRequests: 0,
      successCount: 0,
      failureCount: 0,
      rateLimitHits: 0,
      peakConcurrency: this.config.initial,
    };
  }

  /**
   * Get current concurrency limit
   */
  getConcurrency(): number {
    return this.metrics.currentConcurrency;
  }

  /**
   * Get current metrics
   */
  getMetrics(): ConcurrencyMetrics {
    return { ...this.metrics };
  }

  /**
   * Record a successful request
   */
  recordSuccess(latencyMs: number): void {
    this.metrics.totalRequests++;
    this.metrics.successCount++;
    this.metrics.consecutiveSuccesses++;
    this.metrics.consecutiveFailures = 0;
    this.addLatency(latencyMs);

    this.tryScaleUp();
  }

  /**
   * Record a failed request
   */
  recordFailure(isRateLimit: boolean = false): void {
    this.metrics.totalRequests++;
    this.metrics.failureCount++;
    this.metrics.consecutiveFailures++;
    this.metrics.consecutiveSuccesses = 0;

    if (isRateLimit) {
      this.metrics.rateLimitHits++;
      this.handleRateLimit();
    } else {
      this.tryScaleDown();
    }
  }

  /**
   * Handle rate limit (429) response
   */
  private handleRateLimit(): void {
    // Immediately drop to minimum
    this.metrics.currentConcurrency = this.config.min;
    this.metrics.consecutiveSuccesses = 0;
    this.lastAdjustmentTime = Date.now();

    console.warn('[AdaptiveConcurrency] Rate limit hit, dropping to minimum', {
      concurrency: this.config.min,
    });
  }

  /**
   * Try to scale up concurrency
   */
  private tryScaleUp(): void {
    if (!this.canAdjust()) return;

    const avgLatency = this.getAverageLatency();
    const shouldScaleUp =
      this.metrics.consecutiveSuccesses >= this.config.scaleUpThreshold &&
      avgLatency < this.config.latencyThresholdMs * 0.66; // Under 2/3 of threshold

    if (shouldScaleUp && this.metrics.currentConcurrency < this.config.max) {
      const newConcurrency = Math.min(
        this.metrics.currentConcurrency + this.config.scaleUpStep,
        this.config.max
      );

      console.info('[AdaptiveConcurrency] Scaling up', {
        from: this.metrics.currentConcurrency,
        to: newConcurrency,
        avgLatency,
        consecutiveSuccesses: this.metrics.consecutiveSuccesses,
      });

      this.metrics.currentConcurrency = newConcurrency;
      this.metrics.peakConcurrency = Math.max(this.metrics.peakConcurrency, newConcurrency);
      this.metrics.consecutiveSuccesses = 0;
      this.lastAdjustmentTime = Date.now();
    }
  }

  /**
   * Try to scale down concurrency
   */
  private tryScaleDown(): void {
    if (!this.canAdjust()) return;

    const avgLatency = this.getAverageLatency();
    const errorRate = this.getErrorRate();

    const shouldScaleDown =
      errorRate > 0.2 || // Over 20% error rate
      avgLatency > this.config.latencyThresholdMs * 1.66; // Over 5 seconds

    if (shouldScaleDown && this.metrics.currentConcurrency > this.config.min) {
      const newConcurrency = Math.max(
        Math.floor(this.metrics.currentConcurrency / 2),
        this.config.min
      );

      console.warn('[AdaptiveConcurrency] Scaling down', {
        from: this.metrics.currentConcurrency,
        to: newConcurrency,
        avgLatency,
        errorRate,
      });

      this.metrics.currentConcurrency = newConcurrency;
      this.metrics.consecutiveFailures = 0;
      this.lastAdjustmentTime = Date.now();
    }
  }

  private canAdjust(): boolean {
    return Date.now() - this.lastAdjustmentTime >= this.adjustmentCooldownMs;
  }

  private addLatency(latencyMs: number): void {
    this.metrics.recentLatencies.push(latencyMs);
    // Keep only last 50 latencies
    if (this.metrics.recentLatencies.length > 50) {
      this.metrics.recentLatencies.shift();
    }
  }

  private getAverageLatency(): number {
    if (this.metrics.recentLatencies.length === 0) return 0;
    const sum = this.metrics.recentLatencies.reduce((a, b) => a + b, 0);
    return sum / this.metrics.recentLatencies.length;
  }

  private getErrorRate(): number {
    if (this.metrics.totalRequests === 0) return 0;
    return this.metrics.failureCount / this.metrics.totalRequests;
  }
}
```

**Step 2: Commit**

```bash
git add src/lib/youtube/adaptive-concurrency.ts
git commit -m "feat(youtube): add adaptive concurrency controller"
```

### Task 3.3: Create Index File

**Files:**
- Create: `src/lib/youtube/index.ts`

**Step 1: Create the file**

```typescript
export * from './error-classifier';
export * from './adaptive-concurrency';
```

**Step 2: Commit**

```bash
git add src/lib/youtube/index.ts
git commit -m "feat(youtube): add lib index export"
```

---

## Phase 4: Logging Activities (日志记录)

### Task 4.1: Add Sync Log Activities

**Files:**
- Create: `src/workers/node/activities/youtube-logs.ts`

**Step 1: Create the file**

```typescript
/**
 * YouTube Sync and Processing Log Activities
 */

import { db } from '~/server/db';

// ============================================
// Sync Log Activities
// ============================================

export interface CreateSyncLogInput {
  syncType: 'scheduled' | 'manual';
  totalChannels: number;
}

export async function createSyncLog(input: CreateSyncLogInput): Promise<string> {
  const log = await db.youTubeSyncLog.create({
    data: {
      syncType: input.syncType,
      status: 'running',
      totalChannels: input.totalChannels,
    },
  });

  console.info('[YouTube Logs] Created sync log', { id: log.id, ...input });
  return log.id;
}

export interface RecordChannelSyncInput {
  syncLogId: string;
  channelId: string;
  channelName: string;
  status: 'success' | 'failed' | 'skipped';
  videosFound: number;
  durationMs: number;
  errorMessage?: string;
}

export async function recordChannelSync(input: RecordChannelSyncInput): Promise<void> {
  await db.youTubeSyncChannelLog.create({
    data: {
      syncLogId: input.syncLogId,
      channelId: input.channelId,
      channelName: input.channelName,
      status: input.status,
      videosFound: input.videosFound,
      durationMs: input.durationMs,
      errorMessage: input.errorMessage,
    },
  });

  // Update sync log counters
  const updateData = input.status === 'success'
    ? { successChannels: { increment: 1 }, newVideosFound: { increment: input.videosFound } }
    : input.status === 'failed'
    ? { failedChannels: { increment: 1 } }
    : {};

  if (Object.keys(updateData).length > 0) {
    await db.youTubeSyncLog.update({
      where: { id: input.syncLogId },
      data: updateData,
    });
  }
}

export interface CompleteSyncLogInput {
  syncLogId: string;
  status: 'completed' | 'failed';
  processingBatchId?: string;
}

export async function completeSyncLog(input: CompleteSyncLogInput): Promise<void> {
  await db.youTubeSyncLog.update({
    where: { id: input.syncLogId },
    data: {
      status: input.status,
      completedAt: new Date(),
    },
  });

  // Link processing batch if provided
  if (input.processingBatchId) {
    await db.youTubeProcessingBatch.update({
      where: { id: input.processingBatchId },
      data: { syncLogId: input.syncLogId },
    });
  }

  console.info('[YouTube Logs] Completed sync log', input);
}

// ============================================
// LLM Call Log Activities
// ============================================

export interface RecordLLMCallInput {
  videoId: string;
  jobId: string;
  batchId?: string;
  step: 'translating' | 'summarizing' | 'extracting_hotspots';
  model: string;
  provider: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  success: boolean;
  errorMessage?: string;
}

// Cost per 1K tokens (CNY) - approximate for Qwen models
const COST_PER_1K_TOKENS: Record<string, { input: number; output: number }> = {
  'qwen-plus': { input: 0.0008, output: 0.002 },
  'qwen-turbo': { input: 0.0003, output: 0.0006 },
  'qwen-long-latest': { input: 0.0005, output: 0.002 },
  'default': { input: 0.001, output: 0.002 },
};

export async function recordLLMCall(input: RecordLLMCallInput): Promise<void> {
  const costConfig = COST_PER_1K_TOKENS[input.model] ?? COST_PER_1K_TOKENS.default;
  const estimatedCost =
    (input.inputTokens / 1000) * costConfig.input +
    (input.outputTokens / 1000) * costConfig.output;

  const totalTokens = input.inputTokens + input.outputTokens;

  await db.youTubeLLMCallLog.create({
    data: {
      videoId: input.videoId,
      jobId: input.jobId,
      batchId: input.batchId,
      step: input.step,
      model: input.model,
      provider: input.provider,
      inputTokens: input.inputTokens,
      outputTokens: input.outputTokens,
      totalTokens,
      estimatedCost,
      latencyMs: input.latencyMs,
      success: input.success,
      errorMessage: input.errorMessage,
    },
  });

  // Update job token counts
  if (input.success) {
    await db.youTubeVideoJob.update({
      where: { id: input.jobId },
      data: {
        totalInputTokens: { increment: input.inputTokens },
        totalOutputTokens: { increment: input.outputTokens },
        totalTokens: { increment: totalTokens },
        estimatedCost: { increment: estimatedCost },
        llmCallCount: { increment: 1 },
      },
    });

    // Update batch token counts if batchId provided
    if (input.batchId) {
      await db.youTubeProcessingBatch.update({
        where: { id: input.batchId },
        data: {
          totalInputTokens: { increment: input.inputTokens },
          totalOutputTokens: { increment: input.outputTokens },
          totalCost: { increment: estimatedCost },
        },
      });
    }
  }
}

// ============================================
// Batch Concurrency Tracking
// ============================================

export async function updateBatchConcurrency(
  batchId: string,
  currentConcurrency: number
): Promise<void> {
  const batch = await db.youTubeProcessingBatch.findUnique({
    where: { id: batchId },
    select: { peakConcurrency: true },
  });

  const updateData: { currentConcurrency: number; peakConcurrency?: number } = {
    currentConcurrency,
  };

  if (batch && currentConcurrency > batch.peakConcurrency) {
    updateData.peakConcurrency = currentConcurrency;
  }

  await db.youTubeProcessingBatch.update({
    where: { id: batchId },
    data: updateData,
  });
}

export async function recordRateLimitHit(batchId: string): Promise<void> {
  await db.youTubeProcessingBatch.update({
    where: { id: batchId },
    data: { rateLimitHits: { increment: 1 } },
  });
}
```

**Step 2: Export from activities index**

Add to `src/workers/node/activities/index.ts`:

```typescript
export * from './youtube-logs';
```

**Step 3: Commit**

```bash
git add src/workers/node/activities/youtube-logs.ts src/workers/node/activities/index.ts
git commit -m "feat(youtube): add sync and LLM call logging activities"
```

### Task 4.2: Add Activity Proxies for Logs

**Files:**
- Modify: `src/temporal/shared/activity-proxies.ts`

**Step 1: Add log activities interface**

Add to the file:

```typescript
import type {
  CreateSyncLogInput,
  RecordChannelSyncInput,
  CompleteSyncLogInput,
  RecordLLMCallInput,
} from '~/workers/node/activities/youtube-logs';

export interface YouTubeLogActivities {
  createSyncLog: (input: CreateSyncLogInput) => Promise<string>;
  recordChannelSync: (input: RecordChannelSyncInput) => Promise<void>;
  completeSyncLog: (input: CompleteSyncLogInput) => Promise<void>;
  recordLLMCall: (input: RecordLLMCallInput) => Promise<void>;
  updateBatchConcurrency: (batchId: string, concurrency: number) => Promise<void>;
  recordRateLimitHit: (batchId: string) => Promise<void>;
}

export const youtubeLogActivities = proxyActivities<YouTubeLogActivities>({
  startToCloseTimeout: '30s',
  retry: {
    maximumAttempts: 3,
  },
});
```

**Step 2: Commit**

```bash
git add src/temporal/shared/activity-proxies.ts
git commit -m "feat(youtube): add log activity proxies"
```

---

## Phase 5: Notification System (通知系统)

### Task 5.1: Create Notification Activities

**Files:**
- Create: `src/workers/node/activities/notifications.ts`

**Step 1: Create the file**

```typescript
/**
 * System Notification Activities
 */

import { db } from '~/server/db';
import { getRedisPublisher } from '~/lib/progress-pubsub';

export interface CreateNotificationInput {
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  message: string;
  source: 'youtube_sync' | 'youtube_process' | 'system';
  sourceId?: string;
  actionUrl?: string;
  expiresInMinutes?: number;
}

export async function createNotification(input: CreateNotificationInput): Promise<string> {
  const notification = await db.systemNotification.create({
    data: {
      type: input.type,
      title: input.title,
      message: input.message,
      source: input.source,
      sourceId: input.sourceId,
      actionUrl: input.actionUrl,
      expiresAt: input.expiresInMinutes
        ? new Date(Date.now() + input.expiresInMinutes * 60 * 1000)
        : null,
    },
  });

  // Publish to Redis for real-time delivery
  try {
    const publisher = await getRedisPublisher();
    await publisher.publish('system:notifications', JSON.stringify({
      id: notification.id,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      actionUrl: notification.actionUrl,
      createdAt: notification.createdAt.toISOString(),
    }));
  } catch (error) {
    console.warn('[Notifications] Failed to publish to Redis:', error);
  }

  console.info('[Notifications] Created notification', {
    id: notification.id,
    type: input.type,
    title: input.title,
  });

  return notification.id;
}

export async function getUnreadNotifications(limit = 20): Promise<Array<{
  id: string;
  type: string;
  title: string;
  message: string;
  actionUrl: string | null;
  createdAt: Date;
}>> {
  return db.systemNotification.findMany({
    where: {
      isRead: false,
      isDismissed: false,
      OR: [
        { expiresAt: null },
        { expiresAt: { gt: new Date() } },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: {
      id: true,
      type: true,
      title: true,
      message: true,
      actionUrl: true,
      createdAt: true,
    },
  });
}

export async function markNotificationRead(id: string): Promise<void> {
  await db.systemNotification.update({
    where: { id },
    data: { isRead: true },
  });
}

export async function dismissNotification(id: string): Promise<void> {
  await db.systemNotification.update({
    where: { id },
    data: { isDismissed: true },
  });
}

// ============================================
// Notification Helpers for YouTube
// ============================================

export async function notifySyncComplete(params: {
  syncLogId: string;
  successChannels: number;
  failedChannels: number;
  totalChannels: number;
  newVideosFound: number;
}): Promise<void> {
  const { successChannels, failedChannels, totalChannels, newVideosFound } = params;

  let type: 'success' | 'warning' | 'error' = 'success';
  let title: string;
  let message: string;

  if (failedChannels === totalChannels) {
    type = 'error';
    title = 'YouTube 同步失败';
    message = `所有 ${totalChannels} 个频道同步失败`;
  } else if (failedChannels > 0) {
    type = 'warning';
    title = 'YouTube 同步完成（部分失败）';
    message = `${successChannels}/${totalChannels} 频道成功，发现 ${newVideosFound} 个新视频`;
  } else {
    title = 'YouTube 同步完成';
    message = `${successChannels} 个频道同步成功，发现 ${newVideosFound} 个新视频`;
  }

  await createNotification({
    type,
    title,
    message,
    source: 'youtube_sync',
    sourceId: params.syncLogId,
    actionUrl: '/youtube/logs',
  });
}

export async function notifyProcessingComplete(params: {
  batchId: string;
  processedCount: number;
  failedCount: number;
  totalCost: number;
}): Promise<void> {
  const { processedCount, failedCount, totalCost } = params;

  let type: 'success' | 'warning' | 'error' = 'success';
  let title: string;
  let message: string;

  if (processedCount === 0 && failedCount > 0) {
    type = 'error';
    title = '视频处理失败';
    message = `${failedCount} 个视频处理失败`;
  } else if (failedCount > 0) {
    type = 'warning';
    title = '视频处理完成（部分失败）';
    message = `处理 ${processedCount} 个视频，${failedCount} 个失败，消耗 ¥${totalCost.toFixed(2)}`;
  } else {
    title = '视频处理完成';
    message = `成功处理 ${processedCount} 个视频，消耗 ¥${totalCost.toFixed(2)}`;
  }

  await createNotification({
    type,
    title,
    message,
    source: 'youtube_process',
    sourceId: params.batchId,
    actionUrl: '/youtube/logs',
  });
}

export async function notifyBudgetExceeded(dailyBudget: number): Promise<void> {
  await createNotification({
    type: 'error',
    title: '已达到每日预算上限',
    message: `每日预算 ¥${dailyBudget.toFixed(2)} 已用完，处理已暂停`,
    source: 'youtube_process',
    actionUrl: '/youtube/settings',
  });
}

export async function notifyRateLimitHit(): Promise<void> {
  await createNotification({
    type: 'warning',
    title: 'API 限流',
    message: '检测到 DashScope API 限流，已自动降低并发',
    source: 'youtube_process',
    expiresInMinutes: 30, // Auto-expire after 30 minutes
  });
}
```

**Step 2: Export from activities index**

Add to `src/workers/node/activities/index.ts`:

```typescript
export * from './notifications';
```

**Step 3: Commit**

```bash
git add src/workers/node/activities/notifications.ts src/workers/node/activities/index.ts
git commit -m "feat(notifications): add system notification activities"
```

### Task 5.2: Add Notification Activity Proxies

**Files:**
- Modify: `src/temporal/shared/activity-proxies.ts`

**Step 1: Add notification activities**

```typescript
import type { CreateNotificationInput } from '~/workers/node/activities/notifications';

export interface NotificationActivities {
  createNotification: (input: CreateNotificationInput) => Promise<string>;
  notifySyncComplete: (params: {
    syncLogId: string;
    successChannels: number;
    failedChannels: number;
    totalChannels: number;
    newVideosFound: number;
  }) => Promise<void>;
  notifyProcessingComplete: (params: {
    batchId: string;
    processedCount: number;
    failedCount: number;
    totalCost: number;
  }) => Promise<void>;
  notifyBudgetExceeded: (dailyBudget: number) => Promise<void>;
  notifyRateLimitHit: () => Promise<void>;
}

export const notificationActivities = proxyActivities<NotificationActivities>({
  startToCloseTimeout: '10s',
  retry: {
    maximumAttempts: 2,
  },
});
```

**Step 2: Commit**

```bash
git add src/temporal/shared/activity-proxies.ts
git commit -m "feat(notifications): add activity proxies"
```

---

## Phase 6: tRPC Routers (API 层)

### Task 6.1: Create Notification Router

**Files:**
- Create: `src/server/api/routers/notification.ts`
- Modify: `src/server/api/root.ts`

**Step 1: Create the router**

```typescript
/**
 * Notification tRPC Router
 */

import { z } from 'zod';
import { createTRPCRouter, protectedProcedure } from '../trpc';

export const notificationRouter = createTRPCRouter({
  /**
   * Get unread notifications
   */
  getUnread: protectedProcedure
    .input(z.object({ limit: z.number().min(1).max(50).default(20) }).optional())
    .query(async ({ ctx, input }) => {
      return ctx.db.systemNotification.findMany({
        where: {
          isRead: false,
          isDismissed: false,
          OR: [
            { expiresAt: null },
            { expiresAt: { gt: new Date() } },
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: input?.limit ?? 20,
        select: {
          id: true,
          type: true,
          title: true,
          message: true,
          actionUrl: true,
          source: true,
          createdAt: true,
        },
      });
    }),

  /**
   * Get notification count
   */
  getUnreadCount: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.systemNotification.count({
      where: {
        isRead: false,
        isDismissed: false,
        OR: [
          { expiresAt: null },
          { expiresAt: { gt: new Date() } },
        ],
      },
    });
  }),

  /**
   * Mark notification as read
   */
  markRead: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.systemNotification.update({
        where: { id: input.id },
        data: { isRead: true },
      });
      return { success: true };
    }),

  /**
   * Dismiss notification
   */
  dismiss: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.systemNotification.update({
        where: { id: input.id },
        data: { isDismissed: true },
      });
      return { success: true };
    }),

  /**
   * Mark all as read
   */
  markAllRead: protectedProcedure.mutation(async ({ ctx }) => {
    await ctx.db.systemNotification.updateMany({
      where: { isRead: false },
      data: { isRead: true },
    });
    return { success: true };
  }),
});
```

**Step 2: Add to root router**

In `src/server/api/root.ts`:

```typescript
import { notificationRouter } from './routers/notification';

export const appRouter = createTRPCRouter({
  // ... existing routers ...
  notification: notificationRouter,
});
```

**Step 3: Commit**

```bash
git add src/server/api/routers/notification.ts src/server/api/root.ts
git commit -m "feat(api): add notification tRPC router"
```

### Task 6.2: Create YouTube Logs Router

**Files:**
- Modify: `src/server/api/routers/youtube.ts`

**Step 1: Add log-related procedures**

Add to the existing youtube router:

```typescript
/**
 * Get sync logs with channel details
 */
getSyncLogs: protectedProcedure
  .input(z.object({
    limit: z.number().min(1).max(50).default(20),
    cursor: z.string().optional(),
  }))
  .query(async ({ ctx, input }) => {
    const logs = await ctx.db.youTubeSyncLog.findMany({
      take: input.limit + 1,
      cursor: input.cursor ? { id: input.cursor } : undefined,
      orderBy: { startedAt: 'desc' },
      include: {
        channelLogs: {
          orderBy: { createdAt: 'asc' },
        },
        processingBatch: {
          select: {
            id: true,
            status: true,
            totalVideos: true,
            completedVideos: true,
            failedVideos: true,
            totalCost: true,
            totalInputTokens: true,
            totalOutputTokens: true,
            peakConcurrency: true,
            rateLimitHits: true,
          },
        },
      },
    });

    let nextCursor: string | undefined;
    if (logs.length > input.limit) {
      const nextItem = logs.pop();
      nextCursor = nextItem?.id;
    }

    return { logs, nextCursor };
  }),

/**
 * Get single sync log details
 */
getSyncLogDetail: protectedProcedure
  .input(z.object({ id: z.string() }))
  .query(async ({ ctx, input }) => {
    return ctx.db.youTubeSyncLog.findUnique({
      where: { id: input.id },
      include: {
        channelLogs: {
          orderBy: { createdAt: 'asc' },
        },
        processingBatch: {
          include: {
            queueItems: {
              include: {
                video: {
                  select: {
                    id: true,
                    youtubeVideoId: true,
                    title: true,
                    duration: true,
                    thumbnailUrl: true,
                  },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });
  }),

/**
 * Get LLM call logs for a video
 */
getVideoLLMCalls: protectedProcedure
  .input(z.object({ videoId: z.string() }))
  .query(async ({ ctx, input }) => {
    return ctx.db.youTubeLLMCallLog.findMany({
      where: { videoId: input.videoId },
      orderBy: { createdAt: 'asc' },
    });
  }),

/**
 * Get batch processing stats
 */
getBatchStats: protectedProcedure
  .input(z.object({ batchId: z.string() }))
  .query(async ({ ctx, input }) => {
    const batch = await ctx.db.youTubeProcessingBatch.findUnique({
      where: { id: input.batchId },
    });

    if (!batch) return null;

    // Get LLM call stats
    const llmStats = await ctx.db.youTubeLLMCallLog.groupBy({
      by: ['step', 'model'],
      where: { batchId: input.batchId },
      _sum: {
        inputTokens: true,
        outputTokens: true,
        totalTokens: true,
        estimatedCost: true,
      },
      _avg: {
        latencyMs: true,
      },
      _count: true,
    });

    return {
      batch,
      llmStats,
    };
  }),
```

**Step 2: Commit**

```bash
git add src/server/api/routers/youtube.ts
git commit -m "feat(api): add YouTube logs endpoints"
```

---

## Phase 7: Frontend Components (前端页面)

### Task 7.1: Create Notification Provider

**Files:**
- Create: `src/components/notification/NotificationProvider.tsx`

**Step 1: Create the component**

```tsx
'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '~/trpc/react';
import { NotificationToast } from './NotificationToast';

interface Notification {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  message: string;
  actionUrl?: string | null;
}

interface NotificationContextValue {
  notifications: Notification[];
  unreadCount: number;
  dismiss: (id: string) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used within NotificationProvider');
  return ctx;
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Notification[]>([]);

  const { data: notifications = [], refetch } = api.notification.getUnread.useQuery(
    { limit: 10 },
    { refetchInterval: 30000 } // Refetch every 30 seconds
  );

  const { data: unreadCount = 0 } = api.notification.getUnreadCount.useQuery(undefined, {
    refetchInterval: 30000,
  });

  const dismissMutation = api.notification.dismiss.useMutation({
    onSuccess: () => refetch(),
  });

  const markReadMutation = api.notification.markRead.useMutation({
    onSuccess: () => refetch(),
  });

  const markAllReadMutation = api.notification.markAllRead.useMutation({
    onSuccess: () => refetch(),
  });

  // Show new notifications as toasts
  useEffect(() => {
    const newNotifications = notifications.filter(
      n => !toasts.some(t => t.id === n.id)
    );

    if (newNotifications.length > 0) {
      setToasts(prev => [...prev, ...newNotifications.map(n => ({
        id: n.id,
        type: n.type as Notification['type'],
        title: n.title,
        message: n.message,
        actionUrl: n.actionUrl,
      }))]);
    }
  }, [notifications, toasts]);

  const dismiss = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
    dismissMutation.mutate({ id });
  }, [dismissMutation]);

  const markRead = useCallback((id: string) => {
    markReadMutation.mutate({ id });
  }, [markReadMutation]);

  const markAllRead = useCallback(() => {
    markAllReadMutation.mutate();
  }, [markAllReadMutation]);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        notifications: notifications.map(n => ({
          id: n.id,
          type: n.type as Notification['type'],
          title: n.title,
          message: n.message,
          actionUrl: n.actionUrl,
        })),
        unreadCount,
        dismiss,
        markRead,
        markAllRead,
      }}
    >
      {children}

      {/* Toast container */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 w-80">
        {toasts.slice(0, 5).map(toast => (
          <NotificationToast
            key={toast.id}
            notification={toast}
            onDismiss={() => {
              removeToast(toast.id);
              dismiss(toast.id);
            }}
            autoHideMs={toast.type === 'error' ? undefined : 5000}
          />
        ))}
      </div>
    </NotificationContext.Provider>
  );
}
```

**Step 2: Commit**

```bash
git add src/components/notification/NotificationProvider.tsx
git commit -m "feat(ui): add NotificationProvider component"
```

### Task 7.2: Create NotificationToast Component

**Files:**
- Create: `src/components/notification/NotificationToast.tsx`

**Step 1: Create the component**

```tsx
'use client';

import { useEffect, useState } from 'react';
import { X, CheckCircle, AlertTriangle, AlertCircle, Info } from 'lucide-react';
import Link from 'next/link';
import { cn } from '~/lib/utils';

interface Notification {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  message: string;
  actionUrl?: string | null;
}

interface NotificationToastProps {
  notification: Notification;
  onDismiss: () => void;
  autoHideMs?: number;
}

const ICON_MAP = {
  success: CheckCircle,
  warning: AlertTriangle,
  error: AlertCircle,
  info: Info,
};

const COLOR_MAP = {
  success: 'bg-green-50 border-green-200 text-green-800',
  warning: 'bg-yellow-50 border-yellow-200 text-yellow-800',
  error: 'bg-red-50 border-red-200 text-red-800',
  info: 'bg-blue-50 border-blue-200 text-blue-800',
};

const ICON_COLOR_MAP = {
  success: 'text-green-500',
  warning: 'text-yellow-500',
  error: 'text-red-500',
  info: 'text-blue-500',
};

export function NotificationToast({
  notification,
  onDismiss,
  autoHideMs
}: NotificationToastProps) {
  const [isVisible, setIsVisible] = useState(true);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    if (autoHideMs) {
      const timer = setTimeout(() => {
        handleDismiss();
      }, autoHideMs);
      return () => clearTimeout(timer);
    }
  }, [autoHideMs]);

  const handleDismiss = () => {
    setIsLeaving(true);
    setTimeout(() => {
      setIsVisible(false);
      onDismiss();
    }, 300);
  };

  if (!isVisible) return null;

  const Icon = ICON_MAP[notification.type];
  const content = (
    <div
      className={cn(
        'flex items-start gap-3 p-4 rounded-lg border shadow-lg transition-all duration-300',
        COLOR_MAP[notification.type],
        isLeaving ? 'opacity-0 translate-x-4' : 'opacity-100 translate-x-0'
      )}
    >
      <Icon className={cn('w-5 h-5 flex-shrink-0 mt-0.5', ICON_COLOR_MAP[notification.type])} />

      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm">{notification.title}</p>
        <p className="text-sm opacity-90 mt-0.5">{notification.message}</p>
      </div>

      <button
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          handleDismiss();
        }}
        className="flex-shrink-0 opacity-70 hover:opacity-100 transition-opacity"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );

  if (notification.actionUrl) {
    return (
      <Link href={notification.actionUrl} onClick={() => handleDismiss()}>
        {content}
      </Link>
    );
  }

  return content;
}
```

**Step 2: Create index file**

Create `src/components/notification/index.ts`:

```typescript
export * from './NotificationProvider';
export * from './NotificationToast';
```

**Step 3: Commit**

```bash
git add src/components/notification/NotificationToast.tsx src/components/notification/index.ts
git commit -m "feat(ui): add NotificationToast component"
```

### Task 7.3: Integrate NotificationProvider

**Files:**
- Modify: `src/app/providers.tsx` (or create if not exists)
- Modify: `src/app/layout.tsx`

**Step 1: Add to providers**

If `providers.tsx` exists, add NotificationProvider. If not, create it:

```tsx
'use client';

import { SessionProvider } from 'next-auth/react';
import { NotificationProvider } from '~/components/notification';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <NotificationProvider>
        {children}
      </NotificationProvider>
    </SessionProvider>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/providers.tsx src/app/layout.tsx
git commit -m "feat(ui): integrate NotificationProvider in app layout"
```

---

## Phase 8: Log Page UI (日志页面)

### Task 8.1: Create Sync Log List Page

**Files:**
- Create: `src/app/youtube/logs/page.tsx`

**Step 1: Create the page**

```tsx
import { Suspense } from 'react';
import { SyncLogList } from '~/components/youtube/logs/SyncLogList';
import { Skeleton } from '~/components/ui/skeleton';

export const metadata = {
  title: 'YouTube 处理日志 - GitHub Sentinel',
};

export default function YouTubeLogsPage() {
  return (
    <div className="container mx-auto py-6 px-4">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">YouTube 处理日志</h1>
          <p className="text-muted-foreground mt-1">
            查看同步和视频处理的详细日志
          </p>
        </div>
      </div>

      <Suspense fallback={<LogListSkeleton />}>
        <SyncLogList />
      </Suspense>
    </div>
  );
}

function LogListSkeleton() {
  return (
    <div className="space-y-4">
      {[1, 2, 3].map(i => (
        <div key={i} className="border rounded-lg p-4">
          <Skeleton className="h-6 w-48 mb-2" />
          <Skeleton className="h-4 w-96" />
        </div>
      ))}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/youtube/logs/page.tsx
git commit -m "feat(ui): add YouTube logs page"
```

### Task 8.2: Create SyncLogList Component

**Files:**
- Create: `src/components/youtube/logs/SyncLogList.tsx`

**Step 1: Create the component**

```tsx
'use client';

import { useState } from 'react';
import { api } from '~/trpc/react';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import {
  ChevronDown,
  ChevronRight,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';
import { cn } from '~/lib/utils';
import { BatchDetail } from './BatchDetail';

export function SyncLogList() {
  const [expandedLogs, setExpandedLogs] = useState<Set<string>>(new Set());

  const {
    data,
    isLoading,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = api.youtube.getSyncLogs.useInfiniteQuery(
    { limit: 20 },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor,
    }
  );

  const toggleExpand = (id: string) => {
    setExpandedLogs(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const allLogs = data?.pages.flatMap(p => p.logs) ?? [];

  if (allLogs.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        暂无同步日志
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          <RefreshCw className="w-4 h-4 mr-2" />
          刷新
        </Button>
      </div>

      {allLogs.map(log => (
        <div key={log.id} className="border rounded-lg overflow-hidden">
          {/* Header */}
          <button
            onClick={() => toggleExpand(log.id)}
            className="w-full flex items-center justify-between p-4 hover:bg-muted/50 transition-colors"
          >
            <div className="flex items-center gap-3">
              {expandedLogs.has(log.id) ? (
                <ChevronDown className="w-5 h-5 text-muted-foreground" />
              ) : (
                <ChevronRight className="w-5 h-5 text-muted-foreground" />
              )}

              <StatusIcon status={log.status} />

              <div className="text-left">
                <div className="flex items-center gap-2">
                  <span className="font-medium">
                    {new Date(log.startedAt).toLocaleDateString('zh-CN', {
                      month: 'long',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <Badge variant={log.syncType === 'scheduled' ? 'secondary' : 'outline'}>
                    {log.syncType === 'scheduled' ? '定时同步' : '手动触发'}
                  </Badge>
                </div>
                <div className="text-sm text-muted-foreground mt-0.5">
                  频道: {log.successChannels}/{log.totalChannels} |
                  新视频: {log.newVideosFound} 个
                  {log.processingBatch && (
                    <> | 消耗: ¥{log.processingBatch.totalCost.toFixed(2)}</>
                  )}
                </div>
              </div>
            </div>

            <span className="text-sm text-muted-foreground">
              {formatDistanceToNow(new Date(log.startedAt), {
                addSuffix: true,
                locale: zhCN,
              })}
            </span>
          </button>

          {/* Expanded content */}
          {expandedLogs.has(log.id) && (
            <div className="border-t px-4 py-3 bg-muted/30">
              {/* Channel logs */}
              <div className="mb-4">
                <h4 className="text-sm font-medium mb-2">📊 同步阶段</h4>
                <div className="space-y-1 ml-4">
                  {log.channelLogs.map(ch => (
                    <div key={ch.id} className="flex items-center gap-2 text-sm">
                      <StatusIcon status={ch.status} size="sm" />
                      <span>{ch.channelName}</span>
                      <span className="text-muted-foreground">
                        {ch.videosFound} 个新视频
                      </span>
                      {ch.errorMessage && (
                        <span className="text-red-500 text-xs">
                          ({ch.errorMessage})
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Processing batch */}
              {log.processingBatch && (
                <BatchDetail batch={log.processingBatch} />
              )}
            </div>
          )}
        </div>
      ))}

      {hasNextPage && (
        <div className="flex justify-center pt-4">
          <Button
            variant="outline"
            onClick={() => fetchNextPage()}
            disabled={isFetchingNextPage}
          >
            {isFetchingNextPage ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : null}
            加载更多
          </Button>
        </div>
      )}
    </div>
  );
}

function StatusIcon({
  status,
  size = 'md'
}: {
  status: string;
  size?: 'sm' | 'md'
}) {
  const sizeClass = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  switch (status) {
    case 'completed':
    case 'success':
      return <CheckCircle className={cn(sizeClass, 'text-green-500')} />;
    case 'failed':
      return <XCircle className={cn(sizeClass, 'text-red-500')} />;
    case 'running':
      return <Loader2 className={cn(sizeClass, 'text-blue-500 animate-spin')} />;
    default:
      return <AlertTriangle className={cn(sizeClass, 'text-yellow-500')} />;
  }
}
```

**Step 2: Commit**

```bash
git add src/components/youtube/logs/SyncLogList.tsx
git commit -m "feat(ui): add SyncLogList component"
```

### Task 8.3: Create BatchDetail Component

**Files:**
- Create: `src/components/youtube/logs/BatchDetail.tsx`

**Step 1: Create the component**

```tsx
'use client';

import { CheckCircle, XCircle, Clock, Zap, DollarSign } from 'lucide-react';
import { Badge } from '~/components/ui/badge';
import { Progress } from '~/components/ui/progress';

interface BatchDetailProps {
  batch: {
    id: string;
    status: string;
    totalVideos: number;
    completedVideos: number;
    failedVideos: number;
    totalCost: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    peakConcurrency: number;
    rateLimitHits: number;
  };
}

export function BatchDetail({ batch }: BatchDetailProps) {
  const progress = batch.totalVideos > 0
    ? Math.round(((batch.completedVideos + batch.failedVideos) / batch.totalVideos) * 100)
    : 0;

  const totalTokens = batch.totalInputTokens + batch.totalOutputTokens;

  return (
    <div>
      <h4 className="text-sm font-medium mb-2">🎬 处理阶段</h4>

      {/* Progress bar */}
      <div className="mb-3">
        <div className="flex items-center justify-between text-sm mb-1">
          <span className="text-muted-foreground">处理进度</span>
          <span>
            {batch.completedVideos + batch.failedVideos} / {batch.totalVideos}
          </span>
        </div>
        <Progress value={progress} className="h-2" />
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          icon={<CheckCircle className="w-4 h-4 text-green-500" />}
          label="成功"
          value={batch.completedVideos}
        />
        <StatCard
          icon={<XCircle className="w-4 h-4 text-red-500" />}
          label="失败"
          value={batch.failedVideos}
        />
        <StatCard
          icon={<Zap className="w-4 h-4 text-yellow-500" />}
          label="峰值并发"
          value={batch.peakConcurrency}
        />
        <StatCard
          icon={<DollarSign className="w-4 h-4 text-blue-500" />}
          label="消耗"
          value={`¥${batch.totalCost.toFixed(2)}`}
        />
      </div>

      {/* Token usage */}
      <div className="mt-3 text-sm text-muted-foreground">
        Token 消耗: {formatNumber(totalTokens)}
        ({formatNumber(batch.totalInputTokens)} 输入 / {formatNumber(batch.totalOutputTokens)} 输出)
        {batch.rateLimitHits > 0 && (
          <Badge variant="outline" className="ml-2">
            限流 {batch.rateLimitHits} 次
          </Badge>
        )}
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number
}) {
  return (
    <div className="flex items-center gap-2 p-2 bg-background rounded border">
      {icon}
      <div>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="font-medium">{value}</div>
      </div>
    </div>
  );
}

function formatNumber(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return n.toString();
}
```

**Step 2: Create index file**

Create `src/components/youtube/logs/index.ts`:

```typescript
export * from './SyncLogList';
export * from './BatchDetail';
```

**Step 3: Commit**

```bash
git add src/components/youtube/logs/BatchDetail.tsx src/components/youtube/logs/index.ts
git commit -m "feat(ui): add BatchDetail component"
```

### Task 8.4: Add Log Page Link to YouTube Navigation

**Files:**
- Modify: `src/app/youtube/layout.tsx`

**Step 1: Add navigation link**

Add to the navigation section:

```tsx
<Link
  href="/youtube/logs"
  className={cn(
    'px-3 py-2 rounded-md text-sm font-medium transition-colors',
    pathname === '/youtube/logs'
      ? 'bg-primary text-primary-foreground'
      : 'hover:bg-muted'
  )}
>
  处理日志
</Link>
```

**Step 2: Commit**

```bash
git add src/app/youtube/layout.tsx
git commit -m "feat(ui): add logs link to YouTube navigation"
```

---

## Phase 9: Integration Testing (集成测试)

### Task 9.1: Manual Testing Workflow

**Step 1: Push schema and restart worker**

```bash
bunx prisma db push
pm2 restart worker-node
```

**Step 2: Trigger manual sync**

```bash
temporal schedule trigger --schedule-id youtube-daily-sync
```

**Step 3: Monitor workflow**

```bash
temporal workflow list --query "WorkflowType='youtubeDailySyncWorkflow'"
```

**Step 4: Check logs in Prisma Studio**

```bash
bunx prisma studio
```

Verify:
- `youtube_sync_logs` table has entries
- `youtube_sync_channel_logs` has channel-level records
- `youtube_processing_batches` has new fields populated
- `system_notifications` has sync completion notification

**Step 5: Verify UI**

- Navigate to `/youtube/logs`
- Expand a sync log entry
- Check notification toast appears
- Verify all stats display correctly

---

## Summary

### Files Created:
- `src/lib/youtube/error-classifier.ts`
- `src/lib/youtube/adaptive-concurrency.ts`
- `src/lib/youtube/index.ts`
- `src/workers/node/activities/youtube-logs.ts`
- `src/workers/node/activities/notifications.ts`
- `src/server/api/routers/notification.ts`
- `src/components/notification/NotificationProvider.tsx`
- `src/components/notification/NotificationToast.tsx`
- `src/components/notification/index.ts`
- `src/components/youtube/logs/SyncLogList.tsx`
- `src/components/youtube/logs/BatchDetail.tsx`
- `src/components/youtube/logs/index.ts`
- `src/app/youtube/logs/page.tsx`

### Files Modified:
- `prisma/schema.prisma`
- `src/workers/node/activities/youtube.ts`
- `src/workers/node/activities/index.ts`
- `src/temporal/shared/activity-proxies.ts`
- `src/temporal/workflows/youtube-daily-sync.ts`
- `src/server/api/routers/youtube.ts`
- `src/server/api/root.ts`
- `src/app/youtube/layout.tsx`
- `src/app/providers.tsx`

### Total Commits: ~20
