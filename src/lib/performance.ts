/**
 * Performance Utilities
 * T111: Query optimization and caching helpers
 */

/**
 * Simple in-memory cache with TTL
 */
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class MemoryCache<T = unknown> {
  private cache: Map<string, CacheEntry<T>> = new Map();
  private defaultTtlMs: number;

  constructor(defaultTtlMs: number = 60000) {
    this.defaultTtlMs = defaultTtlMs;
  }

  get(key: string): T | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return undefined;
    }

    return entry.value;
  }

  set(key: string, value: T, ttlMs?: number): void {
    const expiresAt = Date.now() + (ttlMs ?? this.defaultTtlMs);
    this.cache.set(key, { value, expiresAt });
  }

  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  /**
   * Get or set with async factory function
   */
  async getOrSet(key: string, factory: () => Promise<T>, ttlMs?: number): Promise<T> {
    const cached = this.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const value = await factory();
    this.set(key, value, ttlMs);
    return value;
  }

  /**
   * Clean up expired entries
   */
  cleanup(): number {
    const now = Date.now();
    let cleaned = 0;
    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(key);
        cleaned++;
      }
    }
    return cleaned;
  }

  get size(): number {
    return this.cache.size;
  }
}

/**
 * Debounce function execution
 */
export function debounce<T extends (...args: unknown[]) => unknown>(
  fn: T,
  delayMs: number
): (...args: Parameters<T>) => void {
  let timeoutId: NodeJS.Timeout | null = null;

  return (...args: Parameters<T>) => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => {
      fn(...args);
      timeoutId = null;
    }, delayMs);
  };
}

/**
 * Throttle function execution
 */
export function throttle<T extends (...args: unknown[]) => unknown>(
  fn: T,
  limitMs: number
): (...args: Parameters<T>) => void {
  let lastRun = 0;
  let pendingArgs: Parameters<T> | null = null;
  let timeoutId: NodeJS.Timeout | null = null;

  return (...args: Parameters<T>) => {
    const now = Date.now();

    if (now - lastRun >= limitMs) {
      lastRun = now;
      fn(...args);
    } else {
      pendingArgs = args;
      if (!timeoutId) {
        timeoutId = setTimeout(
          () => {
            if (pendingArgs) {
              lastRun = Date.now();
              fn(...pendingArgs);
              pendingArgs = null;
            }
            timeoutId = null;
          },
          limitMs - (now - lastRun)
        );
      }
    }
  };
}

/**
 * Batch multiple calls into a single execution
 */
export class Batcher<TKey, TValue> {
  private pending: Map<TKey, { resolve: (v: TValue) => void; reject: (e: Error) => void }[]> =
    new Map();
  private timeoutId: NodeJS.Timeout | null = null;
  private batchFn: (keys: TKey[]) => Promise<Map<TKey, TValue>>;
  private delayMs: number;

  constructor(batchFn: (keys: TKey[]) => Promise<Map<TKey, TValue>>, delayMs: number = 10) {
    this.batchFn = batchFn;
    this.delayMs = delayMs;
  }

  async get(key: TKey): Promise<TValue> {
    return new Promise((resolve, reject) => {
      const existing = this.pending.get(key);
      if (existing) {
        existing.push({ resolve, reject });
      } else {
        this.pending.set(key, [{ resolve, reject }]);
      }

      if (!this.timeoutId) {
        this.timeoutId = setTimeout(() => this.flush(), this.delayMs);
      }
    });
  }

  private async flush(): Promise<void> {
    this.timeoutId = null;
    const pending = this.pending;
    this.pending = new Map();

    const keys = Array.from(pending.keys());
    if (keys.length === 0) return;

    try {
      const results = await this.batchFn(keys);

      for (const [key, callbacks] of pending.entries()) {
        const value = results.get(key);
        if (value !== undefined) {
          callbacks.forEach((cb) => cb.resolve(value));
        } else {
          callbacks.forEach((cb) => cb.reject(new Error(`No result for key: ${String(key)}`)));
        }
      }
    } catch (error) {
      for (const callbacks of pending.values()) {
        callbacks.forEach((cb) => cb.reject(error as Error));
      }
    }
  }
}

/**
 * Measure async function execution time
 */
export async function measureAsync<T>(
  name: string,
  fn: () => Promise<T>,
  logger?: (name: string, durationMs: number) => void
): Promise<T> {
  const start = performance.now();
  try {
    return await fn();
  } finally {
    const duration = performance.now() - start;
    if (logger) {
      logger(name, duration);
    } else {
      console.log(`[perf] ${name}: ${duration.toFixed(2)}ms`);
    }
  }
}

// Shared caches
export const queryCache = new MemoryCache(5 * 60 * 1000); // 5 minutes
export const configCache = new MemoryCache(60 * 60 * 1000); // 1 hour
