/**
 * GitHub Token Pool Manager
 * T025: Manages multiple GitHub tokens to distribute API quota
 */

import Redis from 'ioredis';
import { env } from '~/env';

interface TokenInfo {
  token: string;
  remaining: number;
  resetAt: number;
}

/**
 * Manages a pool of GitHub tokens to maximize API quota utilization
 * Uses Redis to share token state across workers
 */
export class GitHubTokenPool {
  private redis: Redis | null = null;
  private tokens: string[] = [];
  private localTokenIndex = 0;
  private readonly REDIS_KEY_PREFIX = 'github-token:';
  private readonly DEFAULT_REMAINING = 5000;
  private readonly DEFAULT_RESET_MINUTES = 60;

  constructor() {
    this.initializeTokens();
  }

  private initializeTokens(): void {
    // Parse tokens from environment - supports comma-separated list
    const tokenString = env.GITHUB_TOKENS ?? env.GITHUB_TOKEN;
    if (tokenString) {
      this.tokens = tokenString
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t.length > 0);
    }

    if (this.tokens.length === 0) {
      console.warn('No GitHub tokens configured');
    } else {
      console.log(`GitHub Token Pool initialized with ${this.tokens.length} token(s)`);
    }
  }

  /**
   * Connect to Redis for distributed token state management
   */
  async connect(): Promise<void> {
    if (!env.REDIS_URL) {
      console.log('Redis URL not configured, using local token rotation');
      return;
    }

    try {
      this.redis = new Redis(env.REDIS_URL);
      await this.redis.ping();
      console.log('Token Pool connected to Redis');
    } catch (error) {
      console.warn('Failed to connect to Redis, falling back to local rotation:', error);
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
   * Get the best available token based on remaining quota
   */
  async getToken(): Promise<string | null> {
    if (this.tokens.length === 0) {
      return null;
    }

    if (this.tokens.length === 1) {
      return this.tokens[0]!;
    }

    // If Redis is available, use distributed selection
    if (this.redis) {
      return this.getTokenFromRedis();
    }

    // Otherwise, use simple round-robin
    return this.getTokenLocal();
  }

  /**
   * Get token using Redis for distributed coordination
   */
  private async getTokenFromRedis(): Promise<string | null> {
    const now = Date.now();
    let bestToken: string | null = null;
    let bestRemaining = -1;

    for (const token of this.tokens) {
      const info = await this.getTokenInfo(token);

      // Reset quota if past reset time
      if (info.resetAt < now) {
        info.remaining = this.DEFAULT_REMAINING;
        info.resetAt = now + this.DEFAULT_RESET_MINUTES * 60 * 1000;
        await this.updateTokenInfo(token, info);
      }

      // Select token with most remaining quota
      if (info.remaining > bestRemaining) {
        bestRemaining = info.remaining;
        bestToken = token;
      }
    }

    return bestToken;
  }

  /**
   * Simple local round-robin token selection
   */
  private getTokenLocal(): string {
    const token = this.tokens[this.localTokenIndex]!;
    this.localTokenIndex = (this.localTokenIndex + 1) % this.tokens.length;
    return token;
  }

  /**
   * Get token info from Redis
   */
  private async getTokenInfo(token: string): Promise<TokenInfo> {
    if (!this.redis) {
      return {
        token,
        remaining: this.DEFAULT_REMAINING,
        resetAt: Date.now() + this.DEFAULT_RESET_MINUTES * 60 * 1000,
      };
    }

    const key = this.REDIS_KEY_PREFIX + this.hashToken(token);
    const data = await this.redis.get(key);

    if (data) {
      return JSON.parse(data) as TokenInfo;
    }

    return {
      token,
      remaining: this.DEFAULT_REMAINING,
      resetAt: Date.now() + this.DEFAULT_RESET_MINUTES * 60 * 1000,
    };
  }

  /**
   * Update token info in Redis after API response
   */
  async updateTokenInfo(token: string, info: Partial<TokenInfo>): Promise<void> {
    if (!this.redis) return;

    const key = this.REDIS_KEY_PREFIX + this.hashToken(token);
    const existing = await this.getTokenInfo(token);
    const updated = { ...existing, ...info };

    await this.redis.setex(key, 3600, JSON.stringify(updated));
  }

  /**
   * Update quota from GitHub API response headers
   */
  async updateFromHeaders(
    token: string,
    headers: { 'x-ratelimit-remaining'?: string; 'x-ratelimit-reset'?: string }
  ): Promise<void> {
    const remaining = headers['x-ratelimit-remaining']
      ? parseInt(headers['x-ratelimit-remaining'], 10)
      : undefined;
    const resetAt = headers['x-ratelimit-reset']
      ? parseInt(headers['x-ratelimit-reset'], 10) * 1000
      : undefined;

    if (remaining !== undefined || resetAt !== undefined) {
      await this.updateTokenInfo(token, {
        ...(remaining !== undefined && { remaining }),
        ...(resetAt !== undefined && { resetAt }),
      });
    }
  }

  /**
   * Hash token for Redis key (don't store raw tokens as keys)
   */
  private hashToken(token: string): string {
    // Simple hash - first 8 chars + last 4 chars
    return `${token.slice(0, 8)}...${token.slice(-4)}`;
  }

  /**
   * Get total number of tokens in pool
   */
  getPoolSize(): number {
    return this.tokens.length;
  }
}

// Singleton instance
let tokenPoolInstance: GitHubTokenPool | null = null;

export function getTokenPool(): GitHubTokenPool {
  if (!tokenPoolInstance) {
    tokenPoolInstance = new GitHubTokenPool();
  }
  return tokenPoolInstance;
}
