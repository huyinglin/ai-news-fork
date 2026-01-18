/**
 * Shared Helper Functions for Temporal Workflows
 * Extracted from workflows.ts to promote code reuse
 */

import type { RateLimitedError } from '../interfaces';

/**
 * Calculate deterministic jitter based on workflow ID
 * This ensures the same workflow always gets the same jitter
 *
 * @param workflowId - The workflow ID to hash for jitter calculation
 * @param maxMs - Maximum jitter in milliseconds
 * @returns Deterministic jitter value in milliseconds
 */
export function calculateJitter(workflowId: string, maxMs: number): number {
  let hash = 0;
  for (let i = 0; i < workflowId.length; i++) {
    const char = workflowId.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash) % maxMs;
}

/**
 * Split array into chunks of specified size
 *
 * @param array - The array to chunk
 * @param size - The size of each chunk
 * @returns Array of chunks
 */
export function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

/**
 * Check if an error is a rate limited error
 *
 * @param error - The error to check
 * @returns True if the error is a RateLimitedError
 */
export function isRateLimitedError(error: unknown): error is RateLimitedError {
  return (
    error !== null &&
    typeof error === 'object' &&
    'type' in error &&
    (error as { type: string }).type === 'RATE_LIMITED'
  );
}

// Configuration constants
export const BATCH_CONCURRENCY = 10; // Max concurrent workflow executions
export const JITTER_MAX_MS = 60 * 60 * 1000; // 1 hour max jitter
