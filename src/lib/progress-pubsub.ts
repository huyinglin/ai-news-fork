/**
 * Progress Pub/Sub Module
 *
 * Feature: 006-realtime-progress-stream
 * Date: 2026-01-06
 *
 * Provides Redis Pub/Sub functionality for real-time progress events.
 * Includes graceful degradation to database polling when Redis is unavailable.
 */

import Redis from 'ioredis';
import { db } from '~/server/db';
import type { ArxivProgressEvent } from '~/temporal/interfaces/arxiv';
import type { HNProgressEvent } from '~/temporal/interfaces/hackerNews';
import type { TrendingProgressEvent } from '~/temporal/interfaces/trending';

// ============================================
// Singleton Redis Connections
// ============================================

let redisPublisher: Redis | null = null;

/**
 * Get the Redis publisher instance (singleton)
 * Used for publishing progress events from workers
 */
export function getRedisPublisher(): Redis {
  if (!redisPublisher) {
    const redisUrl = process.env.REDIS_URL;

    if (!redisUrl) {
      throw new Error('REDIS_URL environment variable is not set');
    }

    redisPublisher = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
      retryStrategy: (times) => {
        if (times > 3) {
          return null;
        }
        return Math.min(times * 200, 2000);
      },
    });

    redisPublisher.on('error', (err) => {
      console.error('[Redis Publisher] Connection error:', err.message);
    });

    redisPublisher.on('connect', () => {
      console.info('[Redis Publisher] Connected successfully');
    });
  }

  return redisPublisher;
}

/**
 * Create a new Redis subscriber instance
 * Each subscription requires its own connection (ioredis requirement)
 */
export function getRedisSubscriber(): Redis {
  const redisUrl = process.env.REDIS_URL;

  if (!redisUrl) {
    throw new Error('REDIS_URL environment variable is not set');
  }

  const subscriber = new Redis(redisUrl, {
    maxRetriesPerRequest: 3,
    lazyConnect: false, // Connect immediately for subscriptions
    retryStrategy: (times) => {
      if (times > 3) {
        return null;
      }
      return Math.min(times * 200, 2000);
    },
  });

  subscriber.on('error', (err) => {
    console.error('[Redis Subscriber] Connection error:', err.message);
  });

  return subscriber;
}

// ============================================
// Channel Naming
// ============================================

/**
 * Get the Redis channel name for a job's progress events
 */
export function getProgressChannel(jobId: string): string {
  return `hn:progress:${jobId}`;
}

// ============================================
// Publishing
// ============================================

/**
 * Publish a progress event to Redis
 *
 * @param channel - Redis channel name
 * @param message - Progress event to publish
 * @returns true if published successfully, false if Redis unavailable
 */
export async function publishToChannel(
  channel: string,
  message: HNProgressEvent
): Promise<boolean> {
  try {
    const pub = getRedisPublisher();
    await pub.publish(channel, JSON.stringify(message));
    return true;
  } catch (error) {
    console.warn('[Progress Pub/Sub] Failed to publish to Redis:', error);
    return false;
  }
}

// ============================================
// Subscribing
// ============================================

/**
 * Subscribe to a channel and yield messages as an async generator
 *
 * @param channel - Redis channel name
 * @param signal - AbortSignal for cleanup
 */
export async function* subscribeToChannel(
  channel: string,
  signal: AbortSignal
): AsyncGenerator<HNProgressEvent> {
  const subscriber = getRedisSubscriber();
  const messageQueue: HNProgressEvent[] = [];
  let resolver: (() => void) | null = null;
  let isComplete = false;

  // Set up message handler
  const messageHandler = (ch: string, message: string) => {
    if (ch === channel) {
      try {
        const event = JSON.parse(message) as HNProgressEvent;
        // Convert timestamp string back to Date if needed
        if (typeof event.timestamp === 'string') {
          event.timestamp = new Date(event.timestamp);
        }
        messageQueue.push(event);
        if (resolver) {
          resolver();
          resolver = null;
        }
      } catch (error) {
        console.error('[Progress Pub/Sub] Failed to parse message:', error);
      }
    }
  };

  // Set up abort handler
  const abortHandler = () => {
    isComplete = true;
    if (resolver) {
      resolver();
      resolver = null;
    }
  };

  try {
    // Subscribe to channel
    subscriber.on('message', messageHandler);
    await subscriber.subscribe(channel);
    signal.addEventListener('abort', abortHandler);

    // Yield messages as they arrive
    while (!isComplete && !signal.aborted) {
      if (messageQueue.length > 0) {
        const event = messageQueue.shift()!;
        yield event;

        // Check if this is a terminal event
        if (event.type === 'COMPLETED' || event.type === 'FAILED' || event.type === 'CANCELLED') {
          break;
        }
      } else {
        // Wait for next message
        await new Promise<void>((resolve) => {
          resolver = resolve;
          // Also resolve after timeout to check abort status
          setTimeout(() => {
            if (resolver) {
              resolver();
              resolver = null;
            }
          }, 1000);
        });
      }
    }
  } finally {
    // Cleanup
    signal.removeEventListener('abort', abortHandler);
    subscriber.off('message', messageHandler);
    await subscriber.unsubscribe(channel);
    await subscriber.quit();
  }
}

// ============================================
// Database Fallback (Graceful Degradation)
// ============================================

interface PollOptions {
  intervalMs?: number;
}

/**
 * Poll progress events from database (fallback when Redis unavailable)
 *
 * @param jobId - Job ID to poll events for
 * @param signal - AbortSignal for cleanup
 * @param options - Polling options
 */
export async function* pollFromDatabase(
  jobId: string,
  signal: AbortSignal,
  options: PollOptions = {}
): AsyncGenerator<HNProgressEvent> {
  const { intervalMs = 1000 } = options;
  let lastCreatedAt: Date | null = null;
  let isComplete = false;

  while (!isComplete && !signal.aborted) {
    try {
      // Query new events since last seen
      const whereClause: { jobId: string; createdAt?: { gt: Date } } = { jobId };
      if (lastCreatedAt) {
        whereClause.createdAt = { gt: lastCreatedAt };
      }

      const dbEvents = await db.hNProgressEvent.findMany({
        where: whereClause,
        orderBy: { createdAt: 'asc' },
        take: 100,
      });

      for (const event of dbEvents) {
        lastCreatedAt = event.createdAt;

        const progressEvent: HNProgressEvent = {
          id: event.id,
          jobId: event.jobId,
          userId: event.userId,
          type: event.type,
          step: {
            name: event.stepName,
            current: event.stepCurrent,
            total: event.stepTotal,
            status: event.stepStatus.toLowerCase() as HNProgressEvent['step']['status'],
          },
          message: event.message,
          detail: event.detail as HNProgressEvent['detail'],
          timestamp: event.createdAt,
        };

        yield progressEvent;

        // Check for terminal events
        if (event.type === 'COMPLETED' || event.type === 'FAILED' || event.type === 'CANCELLED') {
          isComplete = true;
          break;
        }
      }

      // Wait before next poll
      if (!isComplete && !signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
      }
    } catch (error) {
      console.error('[Progress Pub/Sub] Database poll error:', error);
      // Wait before retry
      await new Promise((resolve) => setTimeout(resolve, intervalMs * 2));
    }
  }
}

// ============================================
// Combined Subscriber with Fallback (FR-011)
// ============================================

/**
 * Check if Redis is healthy
 */
async function isRedisHealthy(): Promise<boolean> {
  try {
    const pub = getRedisPublisher();
    const result = await pub.ping();
    return result === 'PONG';
  } catch {
    return false;
  }
}

/**
 * Subscribe to progress events with automatic fallback to database polling
 *
 * @param jobId - Job ID to subscribe to
 * @param signal - AbortSignal for cleanup
 */
export async function* subscribeProgress(
  jobId: string,
  signal: AbortSignal
): AsyncGenerator<HNProgressEvent> {
  const channel = getProgressChannel(jobId);

  if (await isRedisHealthy()) {
    try {
      yield* subscribeToChannel(channel, signal);
    } catch {
      console.warn('[Progress Pub/Sub] Redis unavailable, falling back to polling');
      yield* pollFromDatabase(jobId, signal, { intervalMs: 1000 });
    }
  } else {
    console.warn('[Progress Pub/Sub] Redis unavailable, using polling mode');
    yield* pollFromDatabase(jobId, signal, { intervalMs: 1000 });
  }
}

// ============================================
// Cleanup
// ============================================

/**
 * Close the Redis publisher connection (for cleanup)
 */
export async function closeRedisPublisher(): Promise<void> {
  if (redisPublisher) {
    await redisPublisher.quit();
    redisPublisher = null;
  }
}

// ============================================
// arXiv Progress Functions
// ============================================

/**
 * Get the Redis channel name for an arXiv job's progress events
 */
export function getArxivProgressChannel(jobId: string): string {
  return `arxiv:progress:${jobId}`;
}

/**
 * Publish an arXiv progress event to Redis
 */
export async function publishArxivToChannel(
  channel: string,
  message: ArxivProgressEvent
): Promise<boolean> {
  try {
    const pub = getRedisPublisher();
    await pub.publish(channel, JSON.stringify(message));
    return true;
  } catch (error) {
    console.warn('[arXiv Progress Pub/Sub] Failed to publish to Redis:', error);
    return false;
  }
}

/**
 * Subscribe to arXiv channel and yield messages as an async generator
 */
export async function* subscribeToArxivChannel(
  channel: string,
  signal: AbortSignal
): AsyncGenerator<ArxivProgressEvent> {
  const subscriber = getRedisSubscriber();
  const messageQueue: ArxivProgressEvent[] = [];
  let resolver: (() => void) | null = null;
  let isComplete = false;

  const messageHandler = (ch: string, message: string) => {
    if (ch === channel) {
      try {
        const event = JSON.parse(message) as ArxivProgressEvent;
        if (typeof event.timestamp === 'string') {
          event.timestamp = new Date(event.timestamp);
        }
        messageQueue.push(event);
        if (resolver) {
          resolver();
          resolver = null;
        }
      } catch (error) {
        console.error('[arXiv Progress Pub/Sub] Failed to parse message:', error);
      }
    }
  };

  const abortHandler = () => {
    isComplete = true;
    if (resolver) {
      resolver();
      resolver = null;
    }
  };

  try {
    subscriber.on('message', messageHandler);
    await subscriber.subscribe(channel);
    signal.addEventListener('abort', abortHandler);

    while (!isComplete && !signal.aborted) {
      if (messageQueue.length > 0) {
        const event = messageQueue.shift()!;
        yield event;

        if (event.type === 'COMPLETED' || event.type === 'FAILED' || event.type === 'CANCELLED') {
          break;
        }
      } else {
        await new Promise<void>((resolve) => {
          resolver = resolve;
          setTimeout(() => {
            if (resolver) {
              resolver();
              resolver = null;
            }
          }, 1000);
        });
      }
    }
  } finally {
    signal.removeEventListener('abort', abortHandler);
    subscriber.off('message', messageHandler);
    await subscriber.unsubscribe(channel);
    await subscriber.quit();
  }
}

/**
 * Poll arXiv progress events from database (fallback when Redis unavailable)
 */
export async function* pollArxivFromDatabase(
  jobId: string,
  signal: AbortSignal,
  options: PollOptions = {}
): AsyncGenerator<ArxivProgressEvent> {
  const { intervalMs = 1000 } = options;
  let lastCreatedAt: Date | null = null;
  let isComplete = false;

  while (!isComplete && !signal.aborted) {
    try {
      const whereClause: { jobId: string; createdAt?: { gt: Date } } = { jobId };
      if (lastCreatedAt) {
        whereClause.createdAt = { gt: lastCreatedAt };
      }

      const dbEvents = await db.arxivProgressEvent.findMany({
        where: whereClause,
        orderBy: { createdAt: 'asc' },
        take: 100,
      });

      for (const event of dbEvents) {
        lastCreatedAt = event.createdAt;

        const progressEvent: ArxivProgressEvent = {
          id: event.id,
          jobId: event.jobId,
          userId: event.userId,
          type: event.type,
          step: {
            name: event.stepName ?? '',
            current: event.stepCurrent ?? 0,
            total: event.stepTotal ?? 0,
            status: event.stepStatus ?? 'PENDING',
          },
          message: event.message,
          detail: event.detail as ArxivProgressEvent['detail'],
          timestamp: event.createdAt,
        };

        yield progressEvent;

        if (event.type === 'COMPLETED' || event.type === 'FAILED' || event.type === 'CANCELLED') {
          isComplete = true;
          break;
        }
      }

      if (!isComplete && !signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
      }
    } catch (error) {
      console.error('[arXiv Progress Pub/Sub] Database poll error:', error);
      await new Promise((resolve) => setTimeout(resolve, intervalMs * 2));
    }
  }
}

/**
 * Subscribe to arXiv progress events with automatic fallback to database polling
 */
export async function* subscribeArxivProgress(
  jobId: string,
  signal: AbortSignal
): AsyncGenerator<ArxivProgressEvent> {
  const channel = getArxivProgressChannel(jobId);

  if (await isRedisHealthy()) {
    try {
      yield* subscribeToArxivChannel(channel, signal);
    } catch {
      console.warn('[arXiv Progress Pub/Sub] Redis unavailable, falling back to polling');
      yield* pollArxivFromDatabase(jobId, signal, { intervalMs: 1000 });
    }
  } else {
    console.warn('[arXiv Progress Pub/Sub] Redis unavailable, using polling mode');
    yield* pollArxivFromDatabase(jobId, signal, { intervalMs: 1000 });
  }
}

// ============================================
// GitHub Trending Progress Functions
// ============================================

/**
 * Get the Redis channel name for a Trending job's progress events
 */
export function getTrendingProgressChannel(jobId: string): string {
  return `trending:progress:${jobId}`;
}

/**
 * Publish a Trending progress event to Redis
 */
export async function publishTrendingToChannel(
  channel: string,
  message: TrendingProgressEvent
): Promise<boolean> {
  try {
    const pub = getRedisPublisher();
    await pub.publish(channel, JSON.stringify(message));
    return true;
  } catch (error) {
    console.warn('[Trending Progress Pub/Sub] Failed to publish to Redis:', error);
    return false;
  }
}

/**
 * Subscribe to Trending channel and yield messages as an async generator
 */
export async function* subscribeToTrendingChannel(
  channel: string,
  signal: AbortSignal
): AsyncGenerator<TrendingProgressEvent> {
  const subscriber = getRedisSubscriber();
  const messageQueue: TrendingProgressEvent[] = [];
  let resolver: (() => void) | null = null;
  let isComplete = false;

  const messageHandler = (ch: string, message: string) => {
    if (ch === channel) {
      try {
        const event = JSON.parse(message) as TrendingProgressEvent;
        if (typeof event.timestamp === 'string') {
          event.timestamp = new Date(event.timestamp);
        }
        messageQueue.push(event);
        if (resolver) {
          resolver();
          resolver = null;
        }
      } catch (error) {
        console.error('[Trending Progress Pub/Sub] Failed to parse message:', error);
      }
    }
  };

  const abortHandler = () => {
    isComplete = true;
    if (resolver) {
      resolver();
      resolver = null;
    }
  };

  try {
    subscriber.on('message', messageHandler);
    await subscriber.subscribe(channel);
    signal.addEventListener('abort', abortHandler);

    while (!isComplete && !signal.aborted) {
      if (messageQueue.length > 0) {
        const event = messageQueue.shift()!;
        yield event;

        if (event.type === 'COMPLETED' || event.type === 'FAILED' || event.type === 'CANCELLED') {
          break;
        }
      } else {
        await new Promise<void>((resolve) => {
          resolver = resolve;
          setTimeout(() => {
            if (resolver) {
              resolver();
              resolver = null;
            }
          }, 1000);
        });
      }
    }
  } finally {
    signal.removeEventListener('abort', abortHandler);
    subscriber.off('message', messageHandler);
    await subscriber.unsubscribe(channel);
    await subscriber.quit();
  }
}

/**
 * Poll Trending progress events from database (fallback when Redis unavailable)
 */
export async function* pollTrendingFromDatabase(
  jobId: string,
  signal: AbortSignal,
  options: PollOptions = {}
): AsyncGenerator<TrendingProgressEvent> {
  const { intervalMs = 1000 } = options;
  let lastCreatedAt: Date | null = null;
  let isComplete = false;

  while (!isComplete && !signal.aborted) {
    try {
      const whereClause: { jobId: string; createdAt?: { gt: Date } } = { jobId };
      if (lastCreatedAt) {
        whereClause.createdAt = { gt: lastCreatedAt };
      }

      const dbEvents = await db.trendingProgressEvent.findMany({
        where: whereClause,
        orderBy: { createdAt: 'asc' },
        take: 100,
      });

      for (const event of dbEvents) {
        lastCreatedAt = event.createdAt;

        const progressEvent: TrendingProgressEvent = {
          id: event.id,
          jobId: event.jobId,
          userId: event.userId,
          type: event.type as TrendingProgressEvent['type'],
          step: {
            name: event.stepName ?? '',
            current: event.stepCurrent ?? 0,
            total: event.stepTotal ?? 0,
            status: event.stepStatus as TrendingProgressEvent['step']['status'],
          },
          message: event.message,
          detail: event.detail as TrendingProgressEvent['detail'],
          timestamp: event.createdAt,
        };

        yield progressEvent;

        if (event.type === 'COMPLETED' || event.type === 'FAILED' || event.type === 'CANCELLED') {
          isComplete = true;
          break;
        }
      }

      if (!isComplete && !signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
      }
    } catch (error) {
      console.error('[Trending Progress Pub/Sub] Database poll error:', error);
      await new Promise((resolve) => setTimeout(resolve, intervalMs * 2));
    }
  }
}

/**
 * Subscribe to Trending progress events with automatic fallback to database polling
 */
export async function* subscribeTrendingProgress(
  jobId: string,
  signal: AbortSignal
): AsyncGenerator<TrendingProgressEvent> {
  const channel = getTrendingProgressChannel(jobId);

  if (await isRedisHealthy()) {
    try {
      yield* subscribeToTrendingChannel(channel, signal);
    } catch {
      console.warn('[Trending Progress Pub/Sub] Redis unavailable, falling back to polling');
      yield* pollTrendingFromDatabase(jobId, signal, { intervalMs: 1000 });
    }
  } else {
    console.warn('[Trending Progress Pub/Sub] Redis unavailable, using polling mode');
    yield* pollTrendingFromDatabase(jobId, signal, { intervalMs: 1000 });
  }
}
