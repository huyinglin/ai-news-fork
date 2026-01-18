# Research: GitHub Sentinel MVP

**Date**: 2026-01-03
**Feature**: 001-github-sentinel-mvp

## 1. Temporal Workflow 最佳实践

### Decision
采用 Temporal TypeScript SDK 定义 Workflow，通过 `proxyActivities` 调用 Node.js 和 Python Worker。

### Rationale
- Temporal 提供持久化执行保证，适合长时间运行的 GitHub 数据抓取和 AI 分析任务
- TypeScript SDK 与 T3 Stack 技术栈一致，便于维护
- 跨语言 Activity 调用通过 `taskQueue` 参数实现，无需额外通信层

### Implementation Pattern
```typescript
// workflows.ts
import { proxyActivities } from '@temporalio/workflow';
import type * as nodeActivities from '../workers/node/activities';

interface PythonActivities {
  analyzeRepoData(data: RepoUpdateData): Promise<AnalysisReport>;
}

const nodeActs = proxyActivities<typeof nodeActivities>({
  startToCloseTimeout: '2 minutes',
  retry: { maximumAttempts: 3 }
});

const pythonActs = proxyActivities<PythonActivities>({
  taskQueue: 'python-queue',
  startToCloseTimeout: '5 minutes'
});

export async function githubSentinelWorkflow(subscriptionId: string): Promise<void> {
  const repoData = await nodeActs.fetchGitHubUpdates(subscriptionId);
  if (repoData.hasChanges) {
    const report = await pythonActs.analyzeRepoData(repoData);
    await nodeActs.saveReport(report);
    await nodeActs.sendNotifications(report);
  }
}
```

### Alternatives Considered
- **BullMQ + Redis**: 缺乏持久化执行保证，复杂任务需要手动实现重试和状态恢复
- **AWS Step Functions**: 厂商锁定，本地开发复杂

---

## 2. GitHub API 集成策略

### Decision
使用 `@octokit/rest` SDK，通过系统级 Personal Access Token (PAT) 访问公开仓库数据。

### Rationale
- Octokit 是 GitHub 官方维护的 SDK，API 覆盖全面
- 系统级 Token 简化用户体验，避免每个用户配置 PAT
- 5000 次/小时配额足够支持中等规模使用

### API Endpoints Used
| 功能 | Endpoint | 说明 |
|------|----------|------|
| 仓库信息 | `GET /repos/{owner}/{repo}` | 验证仓库存在性和公开性 |
| 提交记录 | `GET /repos/{owner}/{repo}/commits` | 获取指定时间范围内的 commits |
| Issues | `GET /repos/{owner}/{repo}/issues` | 包含 PRs，通过 `pull_request` 字段区分 |
| Pull Requests | `GET /repos/{owner}/{repo}/pulls` | 获取 PR 详情和变更文件 |
| 搜索 | `GET /search/repositories` | 支持关键词搜索仓库 |

### Rate Limiting Strategy
```typescript
// github.ts Activity
import { Octokit } from '@octokit/rest';
import { retry } from '@octokit/plugin-retry';
import { throttling } from '@octokit/plugin-throttling';

const MyOctokit = Octokit.plugin(retry, throttling);

const octokit = new MyOctokit({
  auth: process.env.GITHUB_TOKEN,
  throttle: {
    onRateLimit: (retryAfter, options) => {
      console.warn(`Rate limit hit, retrying after ${retryAfter}s`);
      return true; // 自动重试
    },
    onSecondaryRateLimit: (retryAfter, options) => {
      console.warn(`Secondary rate limit, retrying after ${retryAfter}s`);
      return true;
    }
  }
});
```

### Alternatives Considered
- **GraphQL API**: 更高效的数据获取，但学习曲线较陡
- **无认证访问**: 60次/小时配额太低，不适合生产环境

---

## 3. 阿里云百炼 AI 集成

### Decision
使用阿里云百炼 API (DashScope) 调用 qwen3-max 模型进行仓库变更分析。

### Rationale
- qwen3-max 是当前性价比较高的中文大模型
- 支持长上下文（128K tokens），适合分析大量代码变更
- Python SDK 成熟，便于在 Python Worker 中集成

### Implementation Pattern
```python
# analyzer.py Activity
from dashscope import Generation
from temporalio import activity

@activity.defn
async def analyze_repo_data(repo_data: dict) -> str:
    """使用 AI 分析仓库变更数据"""

    prompt = f"""分析以下 GitHub 仓库的最新变更：

仓库：{repo_data['repo_name']}
时间范围：{repo_data['period']}

提交记录：
{format_commits(repo_data['commits'])}

Issues 变更：
{format_issues(repo_data['issues'])}

Pull Requests：
{format_prs(repo_data['pull_requests'])}

请生成一份简洁的变更摘要报告，包括：
1. 核心代码变动概述
2. 重要功能更新
3. Bug 修复情况
4. 值得关注的讨论或决策
"""

    response = Generation.call(
        model='qwen-max',
        prompt=prompt,
        result_format='text',
        max_tokens=2000
    )

    return response.output.text
```

### Model Configuration
| 参数 | 值 | 说明 |
|------|-----|------|
| model | qwen-max | 阿里云百炼最强推理模型 |
| max_tokens | 2000 | 报告输出长度限制 |
| temperature | 0.7 | 平衡创造性和一致性 |

### Alternatives Considered
- **OpenAI GPT-4**: 成本较高，国内访问不稳定
- **本地 LLM (Ollama)**: 需要 GPU 资源，部署复杂度高

---

## 4. 用户认证方案

### Decision
采用 NextAuth.js (Auth.js) 实现邮箱+密码认证，使用 Credentials Provider。

### Rationale
- NextAuth.js 与 T3 Stack 集成良好
- Credentials Provider 支持自定义邮箱密码认证
- 支持 JWT session，适合 API 调用场景

### Implementation Pattern
```typescript
// auth.ts
import NextAuth from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { PrismaAdapter } from '@auth/prisma-adapter';
import bcrypt from 'bcryptjs';

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' }
      },
      async authorize(credentials) {
        const user = await prisma.user.findUnique({
          where: { email: credentials.email }
        });

        if (!user || !await bcrypt.compare(credentials.password, user.password)) {
          return null;
        }

        return { id: user.id, email: user.email };
      }
    })
  ],
  session: { strategy: 'jwt' },
  pages: {
    signIn: '/login',
    signUp: '/register'
  }
});
```

### Security Measures
- 密码使用 bcrypt 哈希存储 (cost factor: 12)
- JWT token 有效期 7 天
- CSRF 保护通过 NextAuth 内置机制

### Alternatives Considered
- **Clerk/Auth0**: 功能完善但增加外部依赖和成本
- **自建 JWT**: 需要处理更多安全细节

---

## 5. 邮件通知服务

### Decision
使用 Nodemailer + SMTP 发送邮件通知。

### Rationale
- Nodemailer 是 Node.js 最成熟的邮件发送库
- SMTP 协议通用，可对接各种邮件服务商
- 开发环境可使用 Ethereal 或 Mailtrap 测试

### Implementation Pattern
```typescript
// email.ts Activity
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

export async function sendReportNotification(
  to: string,
  reportId: string,
  repoName: string
): Promise<void> {
  await transporter.sendMail({
    from: '"GitHub Sentinel" <noreply@github-sentinel.dev>',
    to,
    subject: `新报告已生成: ${repoName}`,
    html: `
      <h2>GitHub Sentinel 报告通知</h2>
      <p>您订阅的仓库 <strong>${repoName}</strong> 有新的更新报告。</p>
      <p><a href="${process.env.APP_URL}/reports/${reportId}">点击查看报告</a></p>
    `
  });
}
```

### Alternatives Considered
- **SendGrid/Mailgun**: 功能更强但增加成本
- **AWS SES**: 需要 AWS 账号配置

---

## 6. 定时任务调度

### Decision
使用 Temporal Schedules 实现定时任务调度。

### Rationale
- Temporal Schedules 与 Workflow 无缝集成
- 支持 cron 表达式，配置灵活
- 内置重试和监控能力

### Implementation Pattern
```typescript
// schedules.ts
import { Client, ScheduleClient } from '@temporalio/client';

export async function setupSchedules(client: Client) {
  const scheduleClient = new ScheduleClient(client.connection);

  // 每日更新任务 - 02:00
  await scheduleClient.create({
    scheduleId: 'daily-updates',
    spec: {
      cronExpressions: ['0 2 * * *'] // 每天 02:00
    },
    action: {
      type: 'startWorkflow',
      workflowType: 'processDailyUpdates',
      taskQueue: 'node-queue'
    }
  });

  // 每周更新任务 - 周一 02:00
  await scheduleClient.create({
    scheduleId: 'weekly-updates',
    spec: {
      cronExpressions: ['0 2 * * 1'] // 每周一 02:00
    },
    action: {
      type: 'startWorkflow',
      workflowType: 'processWeeklyUpdates',
      taskQueue: 'node-queue'
    }
  });
}
```

### Alternatives Considered
- **node-cron**: 无持久化，进程重启后任务丢失
- **Kubernetes CronJob**: 增加运维复杂度

---

## 7. 报告清理策略

### Decision
使用 PostgreSQL 定时任务 (pg_cron) 或 Temporal Schedule 执行每日报告清理。

### Rationale
- 3 个月保留期符合用户需求
- 定期清理防止数据库无限增长
- 软删除策略便于误删恢复

### Implementation Pattern
```sql
-- 报告清理 SQL (每日执行)
DELETE FROM "Report"
WHERE "createdAt" < NOW() - INTERVAL '3 months'
  AND "deletedAt" IS NOT NULL;

-- 软删除超过 3 个月的报告
UPDATE "Report"
SET "deletedAt" = NOW()
WHERE "createdAt" < NOW() - INTERVAL '3 months'
  AND "deletedAt" IS NULL;
```

---

## Summary

所有技术选型均已确认，无需进一步澄清：

| 领域 | 选型 | 状态 |
|------|------|------|
| Workflow 编排 | Temporal TypeScript SDK | ✅ 确认 |
| GitHub API | @octokit/rest + 系统级 Token | ✅ 确认 |
| AI 分析 | 阿里云百炼 qwen3-max | ✅ 确认 |
| 用户认证 | NextAuth.js Credentials | ✅ 确认 |
| 邮件通知 | Nodemailer + SMTP | ✅ 确认 |
| 定时调度 | Temporal Schedules | ✅ 确认 |
| 数据清理 | Temporal Schedule + SQL | ✅ 确认 |
