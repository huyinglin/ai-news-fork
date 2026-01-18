/**
 * GitHub Request Cache Layer
 * T026: Caches GitHub API responses to reduce quota usage
 */

import Redis from 'ioredis';
import { env } from '~/env';

interface CacheOptions {
  ttl?: number; // Time-to-live in seconds
  prefix?: string;
}

interface CachedResponse<T> {
  data: T;
  cachedAt: number;
  expiresAt: number;
}

/**
 * Cache layer for GitHub API responses
 * Uses Redis when available, falls back to in-memory cache
 */
export class GitHubCache {
  private redis: Redis | null = null;
  private memoryCache: Map<string, CachedResponse<unknown>> = new Map();
  private readonly DEFAULT_TTL = 300; // 5 minutes
  private readonly REDIS_KEY_PREFIX = 'github-cache:';
  private readonly MAX_MEMORY_ENTRIES = 1000;

  /**
   * Connect to Redis for distributed caching
   */
  async connect(): Promise<void> {
    if (!env.REDIS_URL) {
      console.log('Redis URL not configured, using in-memory cache');
      return;
    }

    try {
      this.redis = new Redis(env.REDIS_URL);
      await this.redis.ping();
      console.log('GitHub Cache connected to Redis');
    } catch (error) {
      console.warn('Failed to connect to Redis, falling back to in-memory cache:', error);
      this.redis = null;
    }
  }

  /**
   * Disconnect from Redis
   */
  async disconnect(): Promise<void> {
    if (this.redis) {
      await this.redis.quit();
      this.redis = null;
    }
  }

  /**
   * Get cached response or execute fetcher and cache result
   */
  async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: CacheOptions = {}
  ): Promise<T> {
    const ttl = options.ttl ?? this.DEFAULT_TTL;
    const cacheKey = this.buildKey(key, options.prefix);

    // Try to get from cache
    const cached = await this.get<T>(cacheKey);
    if (cached !== null) {
      console.log(`Cache hit: ${cacheKey}`);
      return cached;
    }

    // Fetch fresh data
    console.log(`Cache miss: ${cacheKey}`);
    const data = await fetcher();

    // Cache the result
    await this.set(cacheKey, data, ttl);

    return data;
  }

  /**
   * Get item from cache
   */
  async get<T>(key: string): Promise<T | null> {
    const now = Date.now();

    if (this.redis) {
      const data = await this.redis.get(key);
      if (data) {
        const cached = JSON.parse(data) as CachedResponse<T>;
        if (cached.expiresAt > now) {
          return cached.data;
        }
        // Expired, delete it
        await this.redis.del(key);
      }
    } else {
      const cached = this.memoryCache.get(key) as CachedResponse<T> | undefined;
      if (cached && cached.expiresAt > now) {
        return cached.data;
      }
      // Expired, delete it
      this.memoryCache.delete(key);
    }

    return null;
  }

  /**
   * Set item in cache
   */
  async set<T>(key: string, data: T, ttl: number): Promise<void> {
    const now = Date.now();
    const cached: CachedResponse<T> = {
      data,
      cachedAt: now,
      expiresAt: now + ttl * 1000,
    };

    if (this.redis) {
      await this.redis.setex(key, ttl, JSON.stringify(cached));
    } else {
      // Enforce memory limit
      if (this.memoryCache.size >= this.MAX_MEMORY_ENTRIES) {
        this.evictOldest();
      }
      this.memoryCache.set(key, cached);
    }
  }

  /**
   * Delete item from cache
   */
  async delete(key: string): Promise<void> {
    if (this.redis) {
      await this.redis.del(key);
    } else {
      this.memoryCache.delete(key);
    }
  }

  /**
   * Clear cache by prefix
   */
  async clearByPrefix(prefix: string): Promise<void> {
    const pattern = this.REDIS_KEY_PREFIX + prefix + '*';

    if (this.redis) {
      const keys = await this.redis.keys(pattern);
      if (keys.length > 0) {
        await this.redis.del(...keys);
      }
    } else {
      for (const key of this.memoryCache.keys()) {
        if (key.startsWith(this.REDIS_KEY_PREFIX + prefix)) {
          this.memoryCache.delete(key);
        }
      }
    }
  }

  /**
   * Build cache key with optional prefix
   */
  private buildKey(key: string, prefix?: string): string {
    const parts = [this.REDIS_KEY_PREFIX];
    if (prefix) {
      parts.push(prefix + ':');
    }
    parts.push(key);
    return parts.join('');
  }

  /**
   * Evict oldest entries from memory cache
   */
  private evictOldest(): void {
    const entriesToEvict = Math.floor(this.MAX_MEMORY_ENTRIES * 0.2);
    const entries = Array.from(this.memoryCache.entries())
      .sort((a, b) => a[1].cachedAt - b[1].cachedAt)
      .slice(0, entriesToEvict);

    for (const [key] of entries) {
      this.memoryCache.delete(key);
    }
  }

  /**
   * Generate cache key for repository data
   */
  static repoKey(owner: string, repo: string, resource: string, params?: string): string {
    const parts = [owner, repo, resource];
    if (params) {
      parts.push(params);
    }
    return parts.join(':');
  }

  /**
   * Get cache stats
   */
  getStats(): { size: number; isRedis: boolean } {
    return {
      size: this.redis ? -1 : this.memoryCache.size, // -1 means Redis (distributed)
      isRedis: !!this.redis,
    };
  }
}

// Singleton instance
let cacheInstance: GitHubCache | null = null;

export function getGitHubCache(): GitHubCache {
  if (!cacheInstance) {
    cacheInstance = new GitHubCache();
  }
  return cacheInstance;
}

// Cache TTL constants (in seconds)
export const CACHE_TTL = {
  REPO_INFO: 3600, // 1 hour - repository metadata rarely changes
  COMMITS: 300, // 5 minutes - commits can be frequent
  ISSUES: 600, // 10 minutes - issues change moderately
  PULL_REQUESTS: 600, // 10 minutes - PRs change moderately
  SEARCH: 120, // 2 minutes - search results can change quickly
} as const;
