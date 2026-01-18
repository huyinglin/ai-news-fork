/**
 * Adaptive Concurrency Controller
 * Dynamically adjusts concurrency based on API response metrics
 */

export interface ConcurrencyConfig {
  initial: number;
  min: number;
  max: number;
  scaleUpThreshold: number; // Consecutive successes to trigger scale up
  scaleUpStep: number; // How much to increase on scale up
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
