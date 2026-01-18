# 项目功能&目标
GitHub Sentinel 是一款开源工具类 AI Agent，专为开发者和项目管理人员设计，能够定期（每日/每周）自动获取并汇总订阅的 GitHub 仓库最新动态。其主要功能包括：
- 订阅管理
- 更新获取
- 通知系统
- 报告生成

通过及时获取和推送最新的仓库更新，GitHub Sentinel 大大提高了团队协作效率和项目管理的便捷性，使用户能够更高效地跟踪项目进展，快速响应和处理变更，确保项目始终处于最新状态。



# GitHub Sentinel 系统架构设计文档 (v2.0)

**架构模式：** T3 Stack + Temporal Orchestration + Polyglot Workers (Node/Python)

## 1. 核心设计理念

本架构旨在解决 AI Agent 系统中常见的“长流程脆性”问题。

* **去中心化执行，中心化编排：** 业务逻辑（Workflow）集中定义，具体执行（Activities）分发给最擅长的语言（Node 做 I/O，Python 做 AI）。
* **Durable Execution（持久化执行）：** 无论系统崩溃、重启还是网络抖动，Agent 的执行状态（比如“已经抓取完数据，正在等待 AI 分析”）永远不会丢失，会自动从断点恢复。

---

## 2. 系统架构全景图

我们将系统分为三个物理隔离但逻辑打通的层级：

1. **触发层 (The Trigger / Client):** Next.js (T3 App)。
2. **编排层 (The Orchestrator):** Temporal Server (核心大脑)。
3. **执行层 (The Workers):** 异构 Worker 集群。

---

## 3. 技术栈详细清单

| 模块 | 技术选型 | 职责描述 |
| --- | --- | --- |
| **Web 前端/BFF** | **Next.js (App Router)** | 用户界面、Dashboard、鉴权 (NextAuth)。 |
| **API 通信** | **tRPC** | 前端与 BFF 的类型安全通信。 |
| **编排引擎** | **Temporal** | 负责状态管理、任务分发、重试逻辑、定时调度。 |
| **数据库** | **PostgreSQL** + **Prisma** | 存储用户数据、订阅关系、最终报告。 |
| **Worker A** | **Node.js (TypeScript)** | **I/O 密集型任务**：GitHub API 抓取、邮件发送、Slack 通知。 |
| **Worker B** | **Python 3.10+** | **计算/AI 密集型任务**：数据清洗 (Pandas)、本地 LLM 推理、深度分析。 |
| **基础设施** | **Docker Compose** | 本地一键拉起 Temporal Cluster + DB + Workers。 |

---

## 4. 详细目录结构设计 (Monorepo)

这是一个生产级的代码组织结构：

```text
github-sentinel/
├── docker-compose.yml       // 编排 Temporal, Postgres, Web, Workers
├── prisma/
│   └── schema.prisma        // 业务数据模型
├── src/
│   ├── app/                 // Next.js 前端页面
│   ├── server/              // T3 后端逻辑
│   │   ├── api/trpc/[...]   // tRPC 路由
│   │   └── temporal-client.ts // Temporal Client 单例 (用于 Web 触发任务)
│   │
│   ├── temporal/            // [核心] Temporal 定义
│   │   ├── workflows.ts     // 业务流程定义 (纯 TS 代码)
│   │   └── shared-types.ts  // Node 和 Python 共用的接口定义
│   │
│   └── workers/
│       ├── node/            // Node.js Worker
│       │   ├── activities/  // 具体实现：fetchRepo, sendEmail
│       │   └── worker.ts    // 启动脚本
│       │
│       └── python/          // Python Worker
│           ├── activities/  // 具体实现：analyze_data.py
│           └── worker.py    // 启动脚本
└── package.json

```

---

## 5. 核心组件交互设计

### 5.1 Temporal Workflow (总指挥)

这是系统的灵魂。我们在 TypeScript 中定义整个流程，Temporal 负责将其“翻译”为持久化的执行步骤。

*文件: `src/temporal/workflows.ts*`

```typescript
import { proxyActivities, sleep } from '@temporalio/workflow';
// 定义接口，以便获得类型提示
import type * as nodeActivities from '../workers/node/activities';
// 对于 Python Activity，我们需要手动定义接口或使用 protobuf
interface PythonActivities {
  analyzeRepoData(data: any): Promise<string>;
}

// 1. 代理 Node.js Activities
const { fetchGitHubUpdates, sendNotification }
  = proxyActivities<typeof nodeActivities>({
    startToCloseTimeout: '1 minute', // 超时设置
    retry: { maximumAttempts: 3 }    // 重试策略
  });

// 2. 代理 Python Activities (跨语言调用！)
const { analyzeRepoData }
  = proxyActivities<PythonActivities>({
    taskQueue: 'python-queue',       // 关键：指定派发给 Python Worker
    startToCloseTimeout: '5 minutes'
  });

// === 核心业务流程 ===
export async function githubSentinelWorkflow(repoUrl: string, userId: string): Promise<void> {
  // Step 1: Node Worker 负责抓取数据 (I/O)
  const rawData = await fetchGitHubUpdates(repoUrl);

  if (!rawData || rawData.commits.length === 0) {
    return; // 无更新，结束流程
  }

  // Step 2: Python Worker 负责 AI 分析 (Compute)
  // Temporal 会自动把 rawData 序列化传给 Python
  const analysisReport = await analyzeRepoData(rawData);

  // Step 3: 人工介入 (Human-in-the-Loop) - 可选
  // await waitForApproval(userId);

  // Step 4: Node Worker 发送通知 (I/O)
  await sendNotification(userId, analysisReport);
}

```

### 5.2 Python Worker (AI 大脑)

这是您一直想引入的异构能力。

*文件: `src/workers/python/worker.py*`

```python
import asyncio
from temporalio import activity
from temporalio.client import Client
from temporalio.worker import Worker

# 定义 Activity：这部分代码完全独立，可以是复杂的 Pandas/PyTorch 逻辑
@activity.defn
async def analyze_repo_data(raw_data: dict) -> str:
    print(f"Python 正在分析 {len(raw_data['commits'])} 条提交...")

    # 模拟 AI 分析
    # import pandas as pd
    # df = pd.DataFrame(raw_data['commits'])
    # result = model.predict(df)

    return f"【AI 深度研报】\n经过分析，该项目核心代码变动率为 15%..."

async def main():
    # 连接到 Temporal Server
    client = await Client.connect("localhost:7233")

    # 启动 Worker，监听 'python-queue'
    worker = Worker(
        client,
        task_queue="python-queue",
        activities=[analyze_repo_data],
    )
    print("Python Worker started...")
    await worker.run()

if __name__ == "__main__":
    asyncio.run(main())

```

### 5.3 Node.js Worker (I/O 手脚)

*文件: `src/workers/node/worker.ts*`

```typescript
import { Worker } from '@temporalio/worker';
import * as activities from './activities';

async function run() {
  const worker = await Worker.create({
    workflowsPath: require.resolve('../../temporal/workflows'),
    activities,
    taskQueue: 'node-queue', // 监听 Node 队列
  });

  await worker.run();
}

run().catch(err => console.error(err));

```

### 5.4 T3 前端触发 (The Button)

*文件: `src/server/api/routers/subscription.ts*`

```typescript
import { Client } from '@temporalio/client'; // Temporal Client
// ... tRPC imports

export const subscriptionRouter = createTRPCRouter({
  triggerManually: publicProcedure
    .input(z.object({ repoUrl: z.string() }))
    .mutation(async ({ input }) => {

      const client = new Client(); // 连接 Temporal Server

      // 启动一个 Workflow 实例
      const handle = await client.workflow.start('githubSentinelWorkflow', {
        taskQueue: 'node-queue', // Workflow 逻辑本身在 Node 端跑
        args: [input.repoUrl, 'user_123'],
        workflowId: `sentinel-${Date.now()}`,
      });

      return { workflowId: handle.workflowId };
    }),
});

```

---

## 6. 数据流转图 (Sequence)

当用户点击“立即运行”时：

1. **Browser:** 调用 tRPC `triggerManually`。
2. **Next.js API:** Temporal Client 发送 `StartWorkflow` 指令给 **Temporal Server**。
3. **Temporal Server:** 记录事件，在 `node-queue` 派发任务。
4. **Node Worker:** 领取 `Workflow` 任务，执行代码，遇到 `fetchGitHubUpdates`。
5. **Temporal Server:** 挂起 Workflow，生成一个 `ActivityTask` 派发给 `node-queue`。
6. **Node Worker:** 领取 `ActivityTask`，请求 GitHub API，返回结果 JSON。
7. **Temporal Server:** 恢复 Workflow，继续执行，遇到 `analyzeRepoData`。发现配置了 `python-queue`。
8. **Temporal Server:** 生成 `ActivityTask` 派发给 `python-queue`。
9. **Python Worker:** **(关键跨越)** 领取任务，拿到 JSON，进行 AI 分析，返回 String 结果。
10. **Node Worker:** 再次被唤醒执行 Workflow 后续，发送邮件。
11. **Done.**


## 7. 前端页面设计
前端需要呈现的功能与交互如下：
- 订阅项目管理（增删改查），单独一个页面
- 已生成报告列表，点击可以查看报表详情
- 项目搜索功能
- 研发周期选择
- 报告生成执行
- 生产结果查看


## 8. Agent 设计
- 支持模型切换能力
- 使用阿里云百炼的 qwen3-max 作为默认模型


## 9. 部署策略 (Docker Compose)

这套架构看起来复杂，但部署可以很优雅。

```yaml
version: '3.5'
services:
  # 1. Temporal 核心服务 (由 Temporal 官方维护)
  temporal:
    image: temporalio/auto-setup:latest
    ports:
      - "7233:7233" # Client 连接端口
      - "8233:8233" # UI 端口

  # 2. 你的 T3 应用 (Next.js)
  web:
    build: .
    command: npm run start
    environment:
      - TEMPORAL_ADDRESS=temporal:7233
    ports:
      - "3000:3000"
    depends_on:
      - temporal

  # 3. Node Worker
  worker-node:
    build: .
    command: ts-node src/workers/node/worker.ts
    environment:
      - TEMPORAL_ADDRESS=temporal:7233
    depends_on:
      - temporal

  # 4. Python Worker
  worker-python:
    build:
      context: .
      dockerfile: Dockerfile.python
    command: python src/workers/python/worker.py
    environment:
      - TEMPORAL_ADDRESS=temporal:7233
    depends_on:
      - temporal

```

## 10. 为什么这个架构“无敌”？

1. **各司其职：** 你不需要在 Node.js 里强行写复杂的数学计算，也不需要在 Python 里写高并发的 API 服务。
2. **可观测性 (Observability)：** 打开 `localhost:8233`，你能看到每一个 GitHub 仓库的抓取进度。如果 Python 报错了，你可以在 UI 上看到报错堆栈，修好 Python 代码重启 Worker，**任务会自动从报错的地方重试**，而不需要重新抓取 GitHub（节省 Token）。
3. **未来扩展性：** 想加一个 Go 语言写的 Worker 处理高性能解析？直接加个容器监听 `go-queue` 就行，T3 代码完全不用改。

这就是一个**生产级别**的 AI Agent 架构。