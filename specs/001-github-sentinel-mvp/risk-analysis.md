# Risk Analysis: GitHub Sentinel MVP

**Date**: 2026-01-03
**Feature**: 001-github-sentinel-mvp
**Reference**: spec.md, plan.md

---

## Risk Summary

| ID | Risk | Severity | Status | Mitigation Tasks |
|----|------|----------|--------|------------------|
| R1 | GitHub API 配额瓶颈 | P0 | ✅ Implemented | T023-T028 |
| R2 | AI 服务单点依赖 | P1 | ✅ Implemented | T029-T035 |
| R3 | 定时任务并发压力 | P1 | ✅ Implemented | T036-T038 |
| R4 | 邮件发送失败 | P2 | Accepted | Phase 9 retry |
| R5 | 报告存储膨胀 | P2 | Accepted | T079-T082 cleanup |
| R6 | 用户认证单一 | P3 | Deferred | OAuth future |
| R7 | 搜索体验差 | P3 | Deferred | Debounce future |
| R8 | Temporal 单点故障 | P3 | Accepted | K8s future |

---

## P0 - 必须解决 (Critical)

### R1. GitHub API 配额瓶颈

**Problem Statement**

单一 GitHub Token 限制 5000 次/小时。假设：
- 每个订阅触发 ~10 次 API 调用 (commits + issues + PRs + pagination)
- 500 个活跃订阅 = 5000 次调用/周期
- 达到配额后所有更新任务失败

**Impact**
- 用户无法获取仓库更新
- 系统核心功能不可用
- 用户流失

**Probability**: High (用户规模 > 50 时必然触发)

**Mitigation Strategy**

1. **Token Pool 轮询** - 多 Token 轮换使用
2. **请求缓存** - Redis 缓存 + ETag 条件请求
3. **智能限流** - 实时监控配额，动态调整

**Technical Implementation**

```typescript
// src/workers/node/activities/github-token-pool.ts

interface TokenState {
  token: string;
  remaining: number;
  resetAt: Date;
}

export class GitHubTokenPool {
  private tokens: TokenState[] = [];
  private currentIndex = 0;

  constructor(tokenString: string) {
    // GITHUB_TOKENS=token1,token2,token3
    this.tokens = tokenString.split(',').map(token => ({
      token: token.trim(),
      remaining: 5000,
      resetAt: new Date(),
    }));
  }

  async getAvailableToken(): Promise<string> {
    // 找到配额最多的 token
    const available = this.tokens
      .filter(t => t.remaining > 100 || t.resetAt < new Date())
      .sort((a, b) => b.remaining - a.remaining);

    if (available.length === 0) {
      const nextReset = Math.min(...this.tokens.map(t => t.resetAt.getTime()));
      throw new RateLimitError(`All tokens exhausted. Reset at ${new Date(nextReset)}`);
    }

    return available[0].token;
  }

  updateTokenState(token: string, remaining: number, resetAt: Date): void {
    const state = this.tokens.find(t => t.token === token);
    if (state) {
      state.remaining = remaining;
      state.resetAt = resetAt;
    }
  }
}
```

```typescript
// src/workers/node/activities/github-cache.ts

import Redis from 'ioredis';

export class GitHubRequestCache {
  private redis: Redis;
  private TTL = 3600; // 1 hour

  constructor(redisUrl: string) {
    this.redis = new Redis(redisUrl);
  }

  async getCached<T>(key: string): Promise<{ data: T; etag: string } | null> {
    const cached = await this.redis.get(`github:${key}`);
    if (!cached) return null;
    return JSON.parse(cached);
  }

  async setCached<T>(key: string, data: T, etag: string): Promise<void> {
    await this.redis.setex(
      `github:${key}`,
      this.TTL,
      JSON.stringify({ data, etag })
    );
  }

  // 使用 ETag 进行条件请求，304 响应不计入配额
  async fetchWithCache<T>(
    octokit: Octokit,
    endpoint: string,
    params: Record<string, unknown>
  ): Promise<T> {
    const cacheKey = `${endpoint}:${JSON.stringify(params)}`;
    const cached = await this.getCached<T>(cacheKey);

    const headers: Record<string, string> = {};
    if (cached?.etag) {
      headers['If-None-Match'] = cached.etag;
    }

    try {
      const response = await octokit.request(endpoint, { ...params, headers });
      const etag = response.headers.etag || '';
      await this.setCached(cacheKey, response.data, etag);
      return response.data;
    } catch (error) {
      if (error.status === 304 && cached) {
        return cached.data; // 使用缓存，不消耗配额
      }
      throw error;
    }
  }
}
```

**Related Tasks**: T023-T028

---

## P1 - 应当解决 (High)

### R2. AI 服务单点依赖

**Problem Statement**

完全依赖阿里云百炼 (DashScope) API：
- 服务故障 → 报告生成完全不可用
- 响应超时 → 工作流阻塞
- 配额耗尽 → 无法生成新报告

**Impact**
- 核心功能（AI 分析）不可用
- 用户只能看到原始数据
- 付费用户体验差

**Probability**: Medium (云服务偶发故障)

**Mitigation Strategy**

1. **多 Provider 降级链**: Qwen → OpenAI → Template
2. **超时控制**: 单次调用 30s 超时
3. **熔断器模式**: 连续失败后快速失败

**Technical Implementation**

```python
# src/workers/python/activities/ai_providers/__init__.py

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import List

@dataclass
class AnalyzeInput:
    repo_name: str
    commits: List[dict]
    issues: List[dict]
    pull_requests: List[dict]

@dataclass
class AnalyzeOutput:
    title: str
    content: str
    summary: str
    provider: str  # 记录使用的 provider

class AIProvider(ABC):
    @abstractmethod
    async def analyze(self, input: AnalyzeInput) -> AnalyzeOutput:
        pass

    @abstractmethod
    def is_available(self) -> bool:
        pass
```

```python
# src/workers/python/activities/ai_providers/qwen.py

import dashscope
from dashscope import Generation

class QwenProvider(AIProvider):
    def __init__(self, api_key: str):
        dashscope.api_key = api_key
        self._available = True
        self._failure_count = 0

    def is_available(self) -> bool:
        return self._available and self._failure_count < 3

    async def analyze(self, input: AnalyzeInput) -> AnalyzeOutput:
        try:
            response = Generation.call(
                model='qwen-max',
                prompt=self._build_prompt(input),
                timeout=30
            )
            self._failure_count = 0
            return self._parse_response(response, 'qwen')
        except Exception as e:
            self._failure_count += 1
            if self._failure_count >= 3:
                self._available = False
            raise
```

```python
# src/workers/python/activities/ai_providers/template.py

class TemplateFallbackProvider(AIProvider):
    """降级方案：基于模板生成结构化报告（无 AI）"""

    def is_available(self) -> bool:
        return True  # 始终可用

    async def analyze(self, input: AnalyzeInput) -> AnalyzeOutput:
        title = f"{input.repo_name} 更新报告"

        content = f"""# {title}

## 提交统计
- 总提交数: {len(input.commits)}
- 贡献者: {len(set(c['author'] for c in input.commits))}

## Issue 变更
- 新建: {len([i for i in input.issues if i['action'] == 'created'])}
- 关闭: {len([i for i in input.issues if i['action'] == 'closed'])}

## PR 变更
- 新建: {len([p for p in input.pull_requests if p['action'] == 'created'])}
- 合并: {len([p for p in input.pull_requests if p['action'] == 'merged'])}

---
*注：AI 服务暂时不可用，此为自动生成的统计报告*
"""
        return AnalyzeOutput(
            title=title,
            content=content,
            summary=f"本周期共 {len(input.commits)} 次提交",
            provider='template'
        )
```

```python
# src/workers/python/activities/ai_facade.py

class AIServiceFacade:
    def __init__(self):
        self.providers = [
            QwenProvider(os.getenv('DASHSCOPE_API_KEY')),
            OpenAIProvider(os.getenv('OPENAI_API_KEY')),
            TemplateFallbackProvider(),
        ]

    async def analyze(self, input: AnalyzeInput) -> AnalyzeOutput:
        errors = []
        for provider in self.providers:
            if not provider.is_available():
                continue
            try:
                result = await provider.analyze(input)
                return result
            except Exception as e:
                errors.append(f"{provider.__class__.__name__}: {e}")
                continue

        # 所有 provider 都失败，使用最后的 template
        return await TemplateFallbackProvider().analyze(input)
```

**Related Tasks**: T029-T035

---

### R3. 定时任务并发压力

**Problem Statement**

所有每日订阅在 02:00 同时触发：
- 1000 个订阅 → 1000 个并发工作流
- GitHub API 瞬时压力
- Worker 资源耗尽

**Impact**
- 系统响应变慢
- 部分任务超时失败
- 资源浪费

**Probability**: High (必然发生)

**Mitigation Strategy**

1. **时间窗口 Jitter**: 在 1 小时窗口内随机分布
2. **并发控制**: 最大 10 个并行子工作流
3. **批量处理**: 分批获取订阅

**Technical Implementation**

```typescript
// src/temporal/workflows.ts

import { sleep, startChild, ParentClosePolicy } from '@temporalio/workflow';

export async function processDailyUpdates(): Promise<BatchProcessOutput> {
  const subscriptions = await getDailySubscriptions();

  // 添加随机 jitter (0-60 分钟)
  const jitterMs = Math.random() * 60 * 60 * 1000;
  await sleep(jitterMs);

  const results: GitHubSentinelOutput[] = [];
  const errors: Array<{ subscriptionId: string; error: string }> = [];

  // 分批处理，每批最多 10 个并发
  const BATCH_SIZE = 10;
  for (let i = 0; i < subscriptions.length; i += BATCH_SIZE) {
    const batch = subscriptions.slice(i, i + BATCH_SIZE);

    const batchResults = await Promise.allSettled(
      batch.map(sub =>
        startChild(githubSentinelWorkflow, {
          args: [{
            subscriptionId: sub.id,
            userId: sub.userId,
            repoOwner: sub.repoOwner,
            repoName: sub.repoName,
            periodStart: sub.lastFetchedAt || new Date(Date.now() - 24 * 60 * 60 * 1000),
            periodEnd: new Date(),
            notifyPref: sub.user.notifyPref,
            userEmail: sub.user.email,
          }],
          parentClosePolicy: ParentClosePolicy.ABANDON,
        })
      )
    );

    for (let j = 0; j < batchResults.length; j++) {
      const result = batchResults[j];
      if (result.status === 'fulfilled') {
        results.push(await result.value.result());
      } else {
        errors.push({
          subscriptionId: batch[j].id,
          error: result.reason.message,
        });
      }
    }

    // 批次间添加小延迟，避免突发
    if (i + BATCH_SIZE < subscriptions.length) {
      await sleep(5000); // 5 秒间隔
    }
  }

  return {
    totalProcessed: subscriptions.length,
    successCount: results.filter(r => r.success).length,
    failureCount: errors.length,
    errors,
  };
}
```

```typescript
// src/temporal/schedules.ts

import { Client } from '@temporalio/client';

export async function setupSchedules(client: Client) {
  // Daily schedule with 1-hour jitter window
  await client.schedule.create({
    scheduleId: 'daily-updates',
    spec: {
      cronExpressions: ['0 2 * * *'], // 02:00 daily
      jitter: '1h', // 随机延迟 0-1 小时
    },
    action: {
      type: 'startWorkflow',
      workflowType: 'processDailyUpdates',
      taskQueue: 'node-queue',
    },
  });

  // Weekly schedule with 1-hour jitter window
  await client.schedule.create({
    scheduleId: 'weekly-updates',
    spec: {
      cronExpressions: ['0 2 * * 1'], // Monday 02:00
      jitter: '1h',
    },
    action: {
      type: 'startWorkflow',
      workflowType: 'processWeeklyUpdates',
      taskQueue: 'node-queue',
    },
  });
}
```

**Related Tasks**: T036-T038

---

## P2 - 可以解决 (Medium)

### R4. 邮件发送失败

**Problem Statement**

邮件服务不稳定时：
- SMTP 连接超时
- 收件箱拒收
- 无重试机制

**Impact**
- 用户错过重要通知
- 站内通知正常，体验不一致

**Probability**: Medium

**Mitigation Strategy**

1. **指数退避重试**: 最多 3 次，间隔 1min/5min/15min
2. **失败状态记录**: 标记 FAILED 并记录原因
3. **站内通知兜底**: 邮件失败时确保站内通知成功

**Technical Implementation**

```typescript
// src/workers/node/activities/email.ts

import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587'),
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendEmail(input: EmailInput): Promise<void> {
  const maxRetries = 3;
  const delays = [60000, 300000, 900000]; // 1min, 5min, 15min

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM,
        to: input.to,
        subject: input.subject,
        html: input.html,
      });
      return; // 成功
    } catch (error) {
      if (attempt < maxRetries - 1) {
        await new Promise(resolve => setTimeout(resolve, delays[attempt]));
      } else {
        throw error; // 最后一次失败，抛出异常
      }
    }
  }
}
```

**Related Tasks**: T097-T099 (Phase 9)

**Status**: Accepted - 在 Phase 9 实现时处理

---

### R5. 报告存储膨胀

**Problem Statement**

报告无限累积：
- 每用户每订阅每周/日一份报告
- 长期运行后存储压力大

**Impact**
- 数据库性能下降
- 存储成本增加

**Probability**: Low (长期问题)

**Mitigation Strategy**

1. **自动清理**: 3 个月前的报告软删除
2. **硬删除**: 软删除 7 天后物理删除
3. **用户导出**: 提供 PDF/Markdown 导出（Future）

**Related Tasks**: T079-T082 (Phase 6)

**Status**: Accepted - 在 Phase 6 cleanupReports workflow 中实现

---

## P3 - 暂不解决 (Low)

### R6. 用户认证单一

**Problem Statement**

仅支持邮箱+密码注册：
- 用户需记忆密码
- 无 OAuth 社交登录

**Impact**
- 注册转化率低
- 用户体验不如竞品

**Probability**: N/A (体验问题)

**Mitigation Strategy**

- **Future**: 添加 GitHub OAuth 登录
- **MVP 接受**: 邮箱密码足够 MVP 验证

**Status**: Deferred - MVP 后考虑

---

### R7. 搜索体验差

**Problem Statement**

搜索无防抖/节流：
- 每次击键触发 API
- 浪费 GitHub 配额
- 用户体验卡顿

**Mitigation Strategy**

```typescript
// Future: src/hooks/useDebounce.ts
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}
```

**Status**: Deferred - Phase 8 搜索功能时考虑

---

### R8. Temporal 单点故障

**Problem Statement**

Temporal Server 单实例部署：
- 服务故障影响所有工作流
- 无高可用保障

**Impact**
- 定时任务无法执行
- 手动更新失败

**Probability**: Low (Temporal 本身稳定)

**Mitigation Strategy**

- **Future**: Kubernetes 部署 Temporal Cluster
- **MVP 接受**: Docker Compose 单实例足够

**Status**: Accepted - 生产部署时升级架构

---

## Risk Matrix

```
Impact
  ^
  │  R1(P0)
H │  ████████
  │
  │  R2(P1)   R3(P1)
M │  ██████   ██████
  │
  │  R4(P2)   R5(P2)   R6(P3)   R7(P3)   R8(P3)
L │  ████     ████     ██       ██       ██
  │
  └──────────────────────────────────────────> Probability
       L        M        H
```

---

## Mitigation Status

| Phase | Tasks | Description | Status |
|-------|-------|-------------|--------|
| Phase 2.5 | T023-T028 | R1: GitHub Token Pool + Cache | ✅ Complete |
| Phase 2.5 | T029-T035 | R2: AI Provider Fallback Chain | ✅ Complete |
| Phase 2.5 | T036-T038 | R3: Jitter + Concurrency Control | ✅ Complete |
| Phase 6 | T079-T082 | R5: Report Cleanup Workflow | Planned |
| Phase 9 | T097-T099 | R4: Email Retry Mechanism | Planned |

---

## Review Schedule

- **MVP Launch**: Re-assess P2/P3 risks
- **100 Users**: Re-assess R1 (API quota)
- **1000 Users**: Re-assess R3 (concurrency), R8 (HA)
- **Quarterly**: Full risk review
