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
  const updateData =
    input.status === 'success'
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
      // Link processing batch if provided
      processingBatchId: input.processingBatchId,
    },
  });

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
  default: { input: 0.001, output: 0.002 },
};

export async function recordLLMCall(input: RecordLLMCallInput): Promise<void> {
  const defaultCost = { input: 0.001, output: 0.002 };
  const costConfig = COST_PER_1K_TOKENS[input.model] ?? defaultCost;
  const estimatedCost =
    (input.inputTokens / 1000) * costConfig.input + (input.outputTokens / 1000) * costConfig.output;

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
