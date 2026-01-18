/**
 * DashScope API Rate Limiter
 *
 * 使用 Redis 实现令牌桶算法的速率限制器
 * 支持 TPM (Tokens Per Minute) 和 RPM (Requests Per Minute) 两种限制
 *
 * Feature: YouTube 批量视频处理队列
 */

import Redis from 'ioredis';

// ============================================
// Types
// ============================================

export interface RateLimitConfig {
  tpm: number; // Tokens Per Minute
  rpm: number; // Requests Per Minute
}

export interface RateLimitStatus {
  canProceed: boolean;
  currentTPM: number;
  currentRPM: number;
  limitTPM: number;
  limitRPM: number;
  waitMs?: number; // 建议等待时间
}

// ============================================
// DashScope Rate Limiter
// ============================================

export class DashScopeRateLimiter {
  private redis: Redis | null = null;
  private config: RateLimitConfig;
  private readonly keyPrefix = 'dashscope:ratelimit';

  constructor(config: RateLimitConfig) {
    this.config = config;
  }

  /**
   * 获取 Redis 客户端（延迟初始化）
   */
  private getRedis(): Redis {
    if (!this.redis) {
      const redisUrl = process.env.REDIS_URL;

      if (!redisUrl) {
        throw new Error('REDIS_URL environment variable is not set');
      }

      this.redis = new Redis(redisUrl, {
        maxRetriesPerRequest: 3,
        lazyConnect: true,
        retryStrategy: (times) => {
          if (times > 3) {
            return null;
          }
          return Math.min(times * 200, 2000);
        },
      });

      this.redis.on('error', (err) => {
        console.error('[DashScope RateLimiter] Redis error:', err.message);
      });
    }

    return this.redis;
  }

  /**
   * 获取当前分钟的时间窗口键
   */
  private getMinuteKey(type: 'tpm' | 'rpm'): string {
    const now = Math.floor(Date.now() / 60000); // 当前分钟
    return `${this.keyPrefix}:${type}:${now}`;
  }

  /**
   * 检查是否可以继续（非阻塞）
   */
  async canProceed(): Promise<RateLimitStatus> {
    try {
      const redis = this.getRedis();
      const tpmKey = this.getMinuteKey('tpm');
      const rpmKey = this.getMinuteKey('rpm');

      const [tpmStr, rpmStr] = await redis.mget(tpmKey, rpmKey);
      const currentTPM = parseInt(tpmStr ?? '0', 10);
      const currentRPM = parseInt(rpmStr ?? '0', 10);

      const canProceed = currentTPM < this.config.tpm && currentRPM < this.config.rpm;

      // 计算需要等待的时间（到下一分钟）
      const now = Date.now();
      const nextMinute = (Math.floor(now / 60000) + 1) * 60000;
      const waitMs = canProceed ? 0 : nextMinute - now;

      return {
        canProceed,
        currentTPM,
        currentRPM,
        limitTPM: this.config.tpm,
        limitRPM: this.config.rpm,
        waitMs: waitMs > 0 ? waitMs : undefined,
      };
    } catch (error) {
      console.error('[DashScope RateLimiter] Error checking rate limit:', error);
      // Redis 错误时允许继续（降级策略）
      return {
        canProceed: true,
        currentTPM: 0,
        currentRPM: 0,
        limitTPM: this.config.tpm,
        limitRPM: this.config.rpm,
      };
    }
  }

  /**
   * 等待直到可以继续（阻塞）
   * @param maxWaitMs 最大等待时间，默认 60 秒
   * @returns 是否成功获取许可
   */
  async waitForPermit(maxWaitMs = 60000): Promise<boolean> {
    const startTime = Date.now();

    while (Date.now() - startTime < maxWaitMs) {
      const status = await this.canProceed();

      if (status.canProceed) {
        return true;
      }

      // 等待建议时间或 5 秒（取较小值）
      const waitTime = Math.min(status.waitMs ?? 5000, 5000, maxWaitMs - (Date.now() - startTime));
      if (waitTime <= 0) break;

      console.info(`[DashScope RateLimiter] Rate limited, waiting ${waitTime}ms...`);
      await this.sleep(waitTime);
    }

    return false;
  }

  /**
   * 记录 API 调用使用量
   * @param tokens 消耗的 token 数量
   */
  async recordUsage(tokens: number): Promise<void> {
    try {
      const redis = this.getRedis();
      const tpmKey = this.getMinuteKey('tpm');
      const rpmKey = this.getMinuteKey('rpm');

      // 使用 Pipeline 批量执行
      const pipeline = redis.pipeline();
      pipeline.incrby(tpmKey, tokens);
      pipeline.incr(rpmKey);
      pipeline.expire(tpmKey, 120); // 2 分钟过期
      pipeline.expire(rpmKey, 120);
      await pipeline.exec();

      console.debug(`[DashScope RateLimiter] Recorded usage: ${tokens} tokens, 1 request`);
    } catch (error) {
      console.error('[DashScope RateLimiter] Error recording usage:', error);
      // 不抛出错误，避免影响主流程
    }
  }

  /**
   * 预估并记录使用量（用于预检）
   * @param estimatedTokens 预估的 token 数量
   * @returns 是否在限制内
   */
  async reserveCapacity(estimatedTokens: number): Promise<boolean> {
    const status = await this.canProceed();

    if (!status.canProceed) {
      return false;
    }

    // 检查预估 token 是否会超限
    if (status.currentTPM + estimatedTokens > this.config.tpm) {
      return false;
    }

    // 记录预留（实际使用时会再次记录，这里只做预检）
    return true;
  }

  /**
   * 获取当前状态（用于监控和日志）
   */
  async getStatus(): Promise<RateLimitStatus> {
    return this.canProceed();
  }

  /**
   * 更新配置（运行时动态调整）
   */
  updateConfig(config: Partial<RateLimitConfig>): void {
    if (config.tpm !== undefined) {
      this.config.tpm = config.tpm;
    }
    if (config.rpm !== undefined) {
      this.config.rpm = config.rpm;
    }
    console.info('[DashScope RateLimiter] Config updated:', this.config);
  }

  /**
   * 关闭 Redis 连接
   */
  async close(): Promise<void> {
    if (this.redis) {
      await this.redis.quit();
      this.redis = null;
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// ============================================
// Singleton Instance
// ============================================

let rateLimiterInstance: DashScopeRateLimiter | null = null;

/**
 * 获取 DashScope 速率限制器单例
 * 默认配置: TPM=100000, RPM=60
 */
export function getDashScopeRateLimiter(config?: RateLimitConfig): DashScopeRateLimiter {
  if (!rateLimiterInstance) {
    rateLimiterInstance = new DashScopeRateLimiter(
      config ?? {
        tpm: 100000,
        rpm: 60,
      }
    );
  } else if (config) {
    rateLimiterInstance.updateConfig(config);
  }

  return rateLimiterInstance;
}

/**
 * 关闭速率限制器（用于测试和清理）
 */
export async function closeDashScopeRateLimiter(): Promise<void> {
  if (rateLimiterInstance) {
    await rateLimiterInstance.close();
    rateLimiterInstance = null;
  }
}
