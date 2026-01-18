/**
 * Progress Publishing Activity
 *
 * Feature: 006-realtime-progress-stream
 * Date: 2026-01-06
 *
 * Publishes progress events to Redis Pub/Sub and persists them to database.
 */

import { createId } from '@paralleldrive/cuid2';
import { getProgressChannel, publishToChannel } from '~/lib/progress-pubsub';
import { db } from '~/server/db';
import type {
  HNProgressEvent,
  HNProgressEventType,
  HNProgressStepStatus,
  PublishProgressInput,
} from '~/temporal/interfaces/hackerNews';
import type { Prisma } from '../../../../generated/prisma';

// ============================================
// Progress Event Publishing Activity
// ============================================

/**
 * Publish a progress event to Redis and persist to database
 *
 * This is a Temporal Activity that handles the non-deterministic I/O operations:
 * 1. Generate unique event ID
 * 2. Publish to Redis Pub/Sub channel
 * 3. Persist to database for history/reconnection support
 *
 * @param input - Progress event input
 */
export async function publishProgress(input: PublishProgressInput): Promise<void> {
  const { jobId, userId, type, step, message, detail } = input;

  // Generate unique event ID and timestamp
  const eventId = createId();
  const timestamp = new Date();

  // Build full progress event
  const event: HNProgressEvent = {
    id: eventId,
    jobId,
    userId,
    type,
    step,
    message,
    detail,
    timestamp,
  };

  // 1. Publish to Redis (non-blocking, don't fail if Redis is down)
  const channel = getProgressChannel(jobId);
  const published = await publishToChannel(channel, event);

  if (!published) {
    console.warn(`[Progress] Failed to publish to Redis, event will be persisted to DB only`);
  }

  // 2. Persist to database (always, for history and reconnection)
  try {
    // Map TypeScript types to Prisma enum values
    const prismaStepStatus = mapStepStatusToPrisma(step.status);
    const prismaEventType = mapEventTypeToPrisma(type);

    await db.hNProgressEvent.create({
      data: {
        id: eventId,
        jobId,
        userId,
        type: prismaEventType,
        stepName: step.name,
        stepCurrent: step.current,
        stepTotal: step.total,
        stepStatus: prismaStepStatus,
        message,
        // Cast detail to Prisma InputJsonValue type
        detail: detail as Prisma.InputJsonValue | undefined,
        createdAt: timestamp,
      },
    });
  } catch (error) {
    console.error(`[Progress] Failed to persist event to database:`, error);
    // Don't throw - we want the workflow to continue even if persistence fails
  }
}

// ============================================
// Helper Functions
// ============================================

/**
 * Map TypeScript step status to Prisma enum
 */
function mapStepStatusToPrisma(
  status: HNProgressStepStatus
): 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' {
  const mapping: Record<HNProgressStepStatus, 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED'> =
    {
      pending: 'PENDING',
      in_progress: 'IN_PROGRESS',
      completed: 'COMPLETED',
      failed: 'FAILED',
    };
  return mapping[status];
}

/**
 * Map TypeScript event type to Prisma enum (same values but ensures type safety)
 */
function mapEventTypeToPrisma(
  type: HNProgressEventType
):
  | 'STARTED'
  | 'FETCHING_IDS'
  | 'FETCHING_DETAILS'
  | 'FETCHING_CONTENT'
  | 'GENERATING_SUMMARY'
  | 'RANKING'
  | 'SAVING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED' {
  return type as ReturnType<typeof mapEventTypeToPrisma>;
}

// ============================================
// Convenience Helpers for Workflow
// ============================================

/**
 * Build progress input for common events
 */
export function buildProgressInput(
  jobId: string,
  userId: string,
  type: HNProgressEventType,
  stepName: string,
  current: number,
  total: number,
  status: HNProgressStepStatus,
  message: string,
  detail?: PublishProgressInput['detail']
): PublishProgressInput {
  return {
    jobId,
    userId,
    type,
    step: {
      name: stepName,
      current,
      total,
      status,
    },
    message,
    detail,
  };
}

/**
 * Pre-defined step names (Chinese)
 */
export const STEP_NAMES = {
  STARTED: '任务启动',
  FETCHING_IDS: '获取文章列表',
  FETCHING_DETAILS: '获取文章详情',
  FETCHING_CONTENT: '抓取文章内容',
  GENERATING_SUMMARY: '生成摘要',
  RANKING: 'AI 排序',
  SAVING: '保存数据',
  COMPLETED: '任务完成',
  FAILED: '任务失败',
  CANCELLED: '任务取消',
} as const;

/**
 * Total number of main steps (excluding detail sub-steps)
 */
export const TOTAL_STEPS = 7;
