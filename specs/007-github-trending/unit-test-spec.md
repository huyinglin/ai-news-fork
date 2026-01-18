# GitHub Trending 单元测试规范

## 1. 测试范围

基于 `docs/007-github-trending/design.md` 设计文档，本文档定义了 GitHub Trending 功能的单元测试规范。

### 1.1 测试模块

| 模块 | 文件路径 | 测试重点 |
|------|----------|----------|
| Activities | `src/workers/node/activities/trending.ts` | 抓取逻辑、LLM 处理、数据存储 |
| Workflow | `src/temporal/workflows.ts` | 工作流执行、取消信号、错误处理 |
| tRPC Router | `src/server/api/routers/trending.ts` | API 接口、权限验证、参数校验 |
| UI Components | `src/components/trending/*.tsx` | 组件渲染、交互行为、状态管理 |

## 2. Activities 单元测试

### 2.1 `fetchTrendingRepos` Activity

**文件**: `__tests__/workers/activities/trending/fetchTrendingRepos.test.ts`

```typescript
describe('fetchTrendingRepos', () => {
  describe('成功场景', () => {
    it('应该使用 Cheerio 成功解析 GitHub Trending 仓库列表', async () => {
      // Given: 模拟 GitHub Trending HTML 响应
      // When: 调用 fetchTrendingRepos('daily')
      // Then: 返回包含 25 个仓库的数组，每个仓库包含必要字段
    });

    it('应该正确解析仓库的所有字段', async () => {
      // 验证: repoFullName, description, language, languageColor,
      //       stars, forks, starsToday, builtBy
    });

    it('应该正确处理 language 参数过滤', async () => {
      // Given: language = 'typescript'
      // When: 调用 fetchTrendingRepos('daily', 'typescript')
      // Then: URL 应该包含 /trending/typescript?since=daily
    });

    it('应该正确处理 dateRange 参数', async () => {
      // 测试: daily, weekly, monthly 三种情况
    });
  });

  describe('降级场景 - Firecrawl', () => {
    it('当 Cheerio 解析返回空数组时，应该降级到 Firecrawl', async () => {
      // Given: Cheerio 返回空数组
      // When: 调用 fetchTrendingRepos
      // Then: 应该调用 Firecrawl API
    });

    it('当直接 HTTP 请求失败时，应该降级到 Firecrawl', async () => {
      // Given: HTTP 请求抛出错误
      // When: 调用 fetchTrendingRepos
      // Then: 应该调用 Firecrawl API
    });

    it('当 Firecrawl 也失败时，应该抛出 FetchError', async () => {
      // Given: 两种方式都失败
      // Then: 抛出 FetchError('All fetch methods failed')
    });
  });

  describe('重试与限流', () => {
    it('遇到 429 状态码时应该等待 Retry-After 后重试', async () => {
      // Given: 第一次返回 429，Retry-After: 60
      // When: 调用 fetchTrendingRepos
      // Then: 等待 60 秒后重试
    });

    it('应该使用指数退避策略进行重试', async () => {
      // Given: 连续失败
      // When: 调用 fetchTrendingRepos
      // Then: 重试间隔为 1s, 2s, 4s
    });

    it('超过最大重试次数时应该抛出错误', async () => {
      // Given: 连续失败 3 次
      // Then: 抛出 'Max retries exceeded'
    });
  });

  describe('边界情况', () => {
    it('应该正确处理缺少 language 字段的仓库', async () => {
      // 某些仓库可能没有明确的编程语言
    });

    it('应该正确处理缺少 builtBy 的仓库', async () => {
      // 某些仓库可能没有贡献者信息
    });

    it('应该正确处理超长描述（截断）', async () => {
      // 描述超过 500 字符时应该截断
    });
  });
});
```

### 2.2 `fetchTrendingDevelopers` Activity

**文件**: `__tests__/workers/activities/trending/fetchTrendingDevelopers.test.ts`

```typescript
describe('fetchTrendingDevelopers', () => {
  describe('成功场景', () => {
    it('应该成功解析 GitHub Trending 开发者列表', async () => {
      // 验证: 返回 25 个开发者
    });

    it('应该正确解析开发者的所有字段', async () => {
      // 验证: username, name, profileUrl, avatarUrl,
      //       popularRepo, sponsorable
    });

    it('应该正确解析 popularRepo 嵌套对象', async () => {
      // 验证: popularRepo.name, popularRepo.description, popularRepo.url
    });
  });

  describe('边界情况', () => {
    it('应该正确处理没有 popularRepo 的开发者', async () => {
      // 某些开发者可能没有热门仓库
    });

    it('应该正确处理 sponsorable 字段', async () => {
      // 验证 sponsorable: true/false
    });
  });
});
```

### 2.3 `generateRepoIntrosBatch` Activity

**文件**: `__tests__/workers/activities/trending/generateRepoIntros.test.ts`

```typescript
describe('generateRepoIntrosBatch', () => {
  describe('成功场景', () => {
    it('应该批量生成仓库中文介绍', async () => {
      // Given: 25 个仓库
      // When: 调用 generateRepoIntrosBatch
      // Then: 每个仓库都有 descriptionCn
    });

    it('应该按批次处理（每批 5 个）', async () => {
      // Given: 25 个仓库
      // When: 调用 generateRepoIntrosBatch
      // Then: LLM 被调用 5 次（5批 × 5个/批）
    });

    it('成功时应该设置 descriptionCnSource 为 "llm"', async () => {
      // 验证 descriptionCnSource: 'llm'
    });
  });

  describe('降级场景', () => {
    it('LLM 失败时应该使用原始描述作为降级', async () => {
      // Given: LLM 调用抛出错误
      // Then: descriptionCn = description, descriptionCnSource = 'fallback'
    });

    it('部分失败不应该影响其他仓库的处理', async () => {
      // Given: 第 3 个仓库 LLM 失败
      // Then: 其他仓库正常处理
    });
  });

  describe('批次间延迟', () => {
    it('批次之间应该有 1 秒延迟', async () => {
      // 验证批次间延迟避免 API 限流
    });
  });
});
```

### 2.4 `startTrendingFetchJob` Activity

**文件**: `__tests__/workers/activities/trending/startTrendingFetchJob.test.ts`

```typescript
describe('startTrendingFetchJob', () => {
  describe('并发控制', () => {
    it('没有正在运行的任务时应该创建新任务', async () => {
      // Given: 没有 IN_PROGRESS 任务
      // When: 调用 startTrendingFetchJob
      // Then: 创建新任务，alreadyRunning: false
    });

    it('有正在运行的任务时应该返回已存在标志', async () => {
      // Given: 存在 IN_PROGRESS 任务（< 15 分钟）
      // When: 调用 startTrendingFetchJob
      // Then: alreadyRunning: true
    });

    it('超时任务（> 15 分钟）应该被标记为失败并允许新任务', async () => {
      // Given: 存在 IN_PROGRESS 任务（> 15 分钟）
      // When: 调用 startTrendingFetchJob
      // Then: 旧任务标记为 FAILED，创建新任务
    });
  });

  describe('事务完整性', () => {
    it('应该在事务中执行所有操作', async () => {
      // 验证: 使用 db.$transaction
    });

    it('事务失败时应该回滚所有操作', async () => {
      // Given: 创建任务时数据库错误
      // Then: 不应该有部分数据残留
    });
  });
});
```

### 2.5 `publishTrendingProgress` Activity

**文件**: `__tests__/workers/activities/trending/publishTrendingProgress.test.ts`

```typescript
describe('publishTrendingProgress', () => {
  describe('持久化顺序', () => {
    it('应该先写数据库，再发布 Redis', async () => {
      // 验证: 数据库写入在 Redis 发布之前
    });

    it('Redis 发布失败不应该影响数据库写入', async () => {
      // Given: Redis 发布抛出错误
      // Then: 数据库仍然成功写入
    });
  });

  describe('事件格式', () => {
    it('应该生成唯一的事件 ID', async () => {
      // 验证: event.id 是唯一的
    });

    it('应该包含正确的事件类型', async () => {
      // 验证: STARTED, FETCHING_REPOS, COMPLETED 等
    });
  });
});
```

### 2.6 `saveTrendingData` Activity

**文件**: `__tests__/workers/activities/trending/saveTrendingData.test.ts`

```typescript
describe('saveTrendingData', () => {
  describe('批量保存', () => {
    it('应该批量保存仓库数据', async () => {
      // Given: 25 个仓库
      // When: 调用 saveTrendingData
      // Then: 数据库中有 25 条 TrendingRepo 记录
    });

    it('应该批量保存开发者数据', async () => {
      // Given: 25 个开发者
      // When: 调用 saveTrendingData
      // Then: 数据库中有 25 条 TrendingDeveloper 记录
    });
  });

  describe('唯一约束', () => {
    it('应该使用 fetchJobId 作为唯一约束的一部分', async () => {
      // 验证: @@unique([repoFullName, dateRange, fetchJobId])
    });

    it('不同 jobId 的相同仓库应该都能保存', async () => {
      // 验证: 多次抓取同一仓库可以保存多条记录
    });
  });
});
```

## 3. Temporal Workflow 单元测试

### 3.1 `trendingFetchWorkflow`

**文件**: `__tests__/temporal/workflows/trendingFetchWorkflow.test.ts`

```typescript
describe('trendingFetchWorkflow', () => {
  describe('正常执行流程', () => {
    it('应该按顺序执行所有步骤', async () => {
      // 验证执行顺序:
      // 1. startTrendingFetchJob
      // 2. fetchTrendingRepos
      // 3. fetchTrendingDevelopers
      // 4. generateRepoIntrosBatch
      // 5. generateDeveloperIntrosBatch
      // 6. saveTrendingData
      // 7. updateTrendingJobStatus
    });

    it('完成时应该返回成功结果', async () => {
      // Then: { success: true, repoCount: 25, devCount: 25 }
    });

    it('应该在每个步骤发布进度事件', async () => {
      // 验证: publishTrendingProgress 被调用 6 次
    });
  });

  describe('取消信号处理', () => {
    it('收到取消信号时应该停止执行', async () => {
      // Given: 执行中发送 cancelTrendingSignal
      // Then: 返回 { success: false, reason: 'cancelled' }
    });

    it('取消时应该更新任务状态为 FAILED', async () => {
      // 验证: status = FAILED, errorMessage = 'User cancelled'
    });

    it('取消时应该发布 CANCELLED 进度事件', async () => {
      // 验证: publishTrendingProgress(jobId, 'CANCELLED', ...)
    });
  });

  describe('错误处理', () => {
    it('活动失败时应该更新任务状态为 FAILED', async () => {
      // Given: fetchTrendingRepos 抛出错误
      // Then: status = FAILED
    });

    it('应该发布 FAILED 进度事件', async () => {
      // 验证: publishTrendingProgress(jobId, 'FAILED', ...)
    });

    it('应该重新抛出错误以触发 Temporal 重试', async () => {
      // 验证: 错误被重新抛出
    });
  });

  describe('并发保护', () => {
    it('已有运行任务时应该返回 already_running', async () => {
      // Given: startTrendingFetchJob 返回 alreadyRunning: true
      // Then: { success: false, reason: 'already_running' }
    });
  });
});
```

## 4. tRPC Router 单元测试

### 4.1 `trending.listRepos`

**文件**: `__tests__/server/routers/trending/listRepos.test.ts`

```typescript
describe('trending.listRepos', () => {
  describe('认证', () => {
    it('未认证用户应该返回 401', async () => {
      // Given: 无 session
      // Then: 抛出 UNAUTHORIZED 错误
    });
  });

  describe('查询功能', () => {
    it('应该返回分页的仓库列表', async () => {
      // Given: 数据库有 50 条记录，page=1, limit=20
      // Then: 返回 20 条记录
    });

    it('应该按 dateRange 过滤', async () => {
      // Given: dateRange = 'WEEKLY'
      // Then: 只返回 WEEKLY 的记录
    });

    it('应该按 language 过滤', async () => {
      // Given: language = 'TypeScript'
      // Then: 只返回 TypeScript 仓库
    });

    it('应该返回最新一批抓取的数据', async () => {
      // 验证: 按 fetchedAt 降序，只取最新 jobId
    });
  });

  describe('参数验证', () => {
    it('应该拒绝无效的 dateRange', async () => {
      // Given: dateRange = 'INVALID'
      // Then: Zod 验证错误
    });

    it('应该拒绝超出范围的 page', async () => {
      // Given: page = -1
      // Then: Zod 验证错误
    });
  });
});
```

### 4.2 `trending.triggerFetch`

**文件**: `__tests__/server/routers/trending/triggerFetch.test.ts`

```typescript
describe('trending.triggerFetch', () => {
  describe('认证', () => {
    it('未认证用户应该返回 401', async () => {
      // 验证 protectedProcedure
    });
  });

  describe('触发工作流', () => {
    it('应该启动 Temporal Workflow', async () => {
      // Given: 调用 triggerFetch({ dateRange: 'DAILY' })
      // Then: temporal.start(trendingFetchWorkflow, ...) 被调用
    });

    it('应该返回 jobId', async () => {
      // 验证: 返回 { jobId: 'xxx' }
    });
  });

  describe('参数传递', () => {
    it('应该正确传递 dateRange 参数', async () => {
      // 验证: workflow 接收到正确的 dateRange
    });

    it('应该传递当前用户 ID', async () => {
      // 验证: params.userId = session.user.id
    });
  });
});
```

### 4.3 `trending.cancelJob`

**文件**: `__tests__/server/routers/trending/cancelJob.test.ts`

```typescript
describe('trending.cancelJob', () => {
  describe('取消功能', () => {
    it('应该发送 Temporal 取消信号', async () => {
      // Given: 有运行中的 workflow
      // When: 调用 cancelJob
      // Then: handle.signal(cancelTrendingSignal) 被调用
    });

    it('没有运行中的任务时应该返回错误', async () => {
      // Given: 没有 IN_PROGRESS 任务
      // Then: 抛出 NOT_FOUND 错误
    });
  });
});
```

### 4.4 `trending.subscribeProgress`

**文件**: `__tests__/server/routers/trending/subscribeProgress.test.ts`

```typescript
describe('trending.subscribeProgress', () => {
  describe('订阅功能', () => {
    it('应该订阅 Redis 频道', async () => {
      // Given: jobId = 'xxx'
      // Then: 订阅 `trending:progress:xxx`
    });

    it('收到消息时应该 yield 事件', async () => {
      // Given: Redis 发布消息
      // Then: subscription 返回对应事件
    });

    it('应该支持 lastEventId 断点续传', async () => {
      // Given: lastEventId = 'event-5'
      // Then: 只返回 event-5 之后的事件
    });
  });
});
```

## 5. UI 组件单元测试

### 5.1 `RepoCard`

**文件**: `__tests__/components/trending/RepoCard.test.tsx`

```typescript
describe('RepoCard', () => {
  describe('渲染', () => {
    it('应该显示仓库完整名称（owner/repo）', () => {
      // 验证: "facebook/react" 正确显示
    });

    it('应该显示排名徽章', () => {
      // 验证: "#1" 显示在渐变背景上
    });

    it('应该显示中文描述（优先）', () => {
      // Given: descriptionCn 存在
      // Then: 显示 descriptionCn 而非 description
    });

    it('descriptionCn 不存在时应该显示原始描述', () => {
      // Given: descriptionCn = null
      // Then: 显示 description
    });

    it('应该显示语言及颜色圆点', () => {
      // 验证: 圆点颜色为 languageColor
    });

    it('应该格式化 stars 数量（k/M）', () => {
      // 验证: 220500 -> "220.5k"
    });

    it('应该显示今日增长徽章', () => {
      // 验证: "+152 today" 绿色徽章
    });

    it('应该显示贡献者头像（最多 5 个）', () => {
      // 验证: builtBy 头像叠加显示
    });
  });

  describe('交互', () => {
    it('点击卡片应该（预留未来功能）', () => {
      // 当前可能无点击行为
    });

    it('点击外链按钮应该打开 GitHub 页面', () => {
      // 验证: window.open 被调用
    });

    it('外链点击不应该触发卡片点击', () => {
      // 验证: e.stopPropagation()
    });
  });

  describe('边界情况', () => {
    it('应该正确处理缺少语言的仓库', () => {
      // Given: language = null
      // Then: 不显示语言部分
    });

    it('应该正确处理空 builtBy 数组', () => {
      // Given: builtBy = []
      // Then: 不显示 "Built by" 部分
    });
  });
});
```

### 5.2 `DeveloperCard`

**文件**: `__tests__/components/trending/DeveloperCard.test.tsx`

```typescript
describe('DeveloperCard', () => {
  describe('渲染', () => {
    it('应该显示开发者名称和用户名', () => {
      // 验证: "Dan Abramov" + "@gaearon"
    });

    it('应该显示头像', () => {
      // 验证: Avatar 组件正确渲染
    });

    it('应该显示紫色渐变排名徽章', () => {
      // 验证: "#1" 紫色渐变背景
    });

    it('应该显示 Sponsor 徽章', () => {
      // Given: sponsorable = true
      // Then: 显示粉色 "Sponsor" 徽章
    });

    it('应该显示热门仓库卡片', () => {
      // 验证: popularRepo.name, popularRepo.description
    });

    it('应该显示中文介绍', () => {
      // 验证: introCn 正确显示
    });
  });

  describe('边界情况', () => {
    it('应该正确处理没有 popularRepo 的情况', () => {
      // Given: popularRepo = null
      // Then: 不显示热门仓库卡片
    });

    it('应该正确处理没有 name 的情况', () => {
      // Given: name = null
      // Then: 显示 username 作为主名称
    });
  });
});
```

### 5.3 `ProgressPanel`

**文件**: `__tests__/components/trending/ProgressPanel.test.tsx`

```typescript
describe('ProgressPanel', () => {
  describe('进度显示', () => {
    it('应该显示所有步骤', () => {
      // 验证: FETCHING_REPOS, FETCHING_DEVELOPERS,
      //       GENERATING_INTRO, SAVING
    });

    it('应该高亮当前步骤', () => {
      // Given: 当前步骤为 GENERATING_INTRO
      // Then: 该步骤显示为 IN_PROGRESS 样式
    });

    it('应该显示已完成步骤的勾选图标', () => {
      // 验证: 完成步骤显示绿色勾选
    });

    it('应该显示步骤进度（x/y）', () => {
      // 验证: "3/25" 格式
    });
  });

  describe('状态', () => {
    it('运行中应该显示 loading 图标', () => {
      // 验证: Loader2 旋转图标
    });

    it('完成时应该显示成功图标', () => {
      // 验证: 绿色勾选图标
    });

    it('失败时应该显示错误图标', () => {
      // 验证: 红色 X 图标
    });

    it('取消时应该显示取消图标', () => {
      // 验证: 灰色 X 图标
    });
  });

  describe('取消功能', () => {
    it('运行中应该显示取消按钮', () => {
      // 验证: 取消按钮可见
    });

    it('点击取消应该调用 onCancel', () => {
      // 验证: onCancel 回调被调用
    });

    it('取消中按钮应该禁用', () => {
      // Given: isCancelling = true
      // Then: 按钮 disabled
    });
  });

  describe('耗时显示', () => {
    it('应该显示已耗时', () => {
      // 验证: "耗时: 1m 30s"
    });

    it('超过 15 分钟应该显示警告', () => {
      // Given: elapsed > 15 * 60
      // Then: 显示黄色警告提示
    });
  });
});
```

### 5.4 `DateRangeSelector`

**文件**: `__tests__/components/trending/DateRangeSelector.test.tsx`

```typescript
describe('DateRangeSelector', () => {
  describe('渲染', () => {
    it('应该显示三个选项', () => {
      // 验证: Daily, Weekly, Monthly
    });

    it('应该高亮当前选中项', () => {
      // Given: value = 'WEEKLY'
      // Then: Weekly 按钮高亮
    });
  });

  describe('交互', () => {
    it('点击应该触发 onChange', () => {
      // Given: 点击 Monthly
      // Then: onChange('MONTHLY')
    });
  });
});
```

### 5.5 `LanguageFilter`

**文件**: `__tests__/components/trending/LanguageFilter.test.tsx`

```typescript
describe('LanguageFilter', () => {
  describe('渲染', () => {
    it('应该显示语言下拉选择器', () => {
      // 验证: Select 组件渲染
    });

    it('应该包含常用编程语言选项', () => {
      // 验证: JavaScript, TypeScript, Python, Go, Rust 等
    });

    it('应该有 "All Languages" 选项', () => {
      // 验证: 默认选项
    });
  });

  describe('交互', () => {
    it('选择语言应该触发 onChange', () => {
      // Given: 选择 TypeScript
      // Then: onChange('typescript')
    });
  });
});
```

## 6. 测试配置

### 6.1 Jest 配置

```javascript
// jest.config.js
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.ts', '**/__tests__/**/*.test.tsx'],
  moduleNameMapper: {
    '^~/(.*)$': '<rootDir>/src/$1',
  },
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  collectCoverageFrom: [
    'src/workers/node/activities/trending.ts',
    'src/temporal/workflows.ts',
    'src/server/api/routers/trending.ts',
    'src/components/trending/**/*.tsx',
  ],
  coverageThreshold: {
    global: {
      branches: 75,
      functions: 80,
      lines: 80,
      statements: 80,
    },
  },
};
```

### 6.2 Mock 配置

```typescript
// __mocks__/prisma.ts
export const prismaMock = {
  trendingFetchJob: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  trendingRepo: {
    createMany: jest.fn(),
    findMany: jest.fn(),
  },
  trendingDeveloper: {
    createMany: jest.fn(),
    findMany: jest.fn(),
  },
  trendingProgressEvent: {
    create: jest.fn(),
    findMany: jest.fn(),
  },
  $transaction: jest.fn((fn) => fn(prismaMock)),
};

// __mocks__/redis.ts
export const redisMock = {
  publish: jest.fn(),
  subscribe: jest.fn(),
};

// __mocks__/temporal.ts
export const temporalMock = {
  start: jest.fn(),
  getHandle: jest.fn(() => ({
    signal: jest.fn(),
  })),
};
```

## 7. 测试数据

### 7.1 Fixtures

```typescript
// __fixtures__/trending.ts

export const mockTrendingRepo = {
  repoFullName: 'facebook/react',
  repoUrl: 'https://github.com/facebook/react',
  description: 'A declarative, efficient, and flexible JavaScript library',
  descriptionCn: '用于构建用户界面的声明式、高效且灵活的 JavaScript 库',
  descriptionCnSource: 'llm',
  language: 'JavaScript',
  languageColor: '#f1e05a',
  stars: 220500,
  forks: 45200,
  starsToday: 152,
  builtBy: [
    { username: 'gaearon', avatar: 'https://avatars.githubusercontent.com/u/810438' },
    { username: 'acdlite', avatar: 'https://avatars.githubusercontent.com/u/3624098' },
  ],
  dateRange: 'DAILY',
  rank: 1,
};

export const mockTrendingDeveloper = {
  username: 'gaearon',
  name: 'Dan Abramov',
  profileUrl: 'https://github.com/gaearon',
  avatarUrl: 'https://avatars.githubusercontent.com/u/810438',
  introCn: 'React 核心团队成员，Redux 作者',
  introCnSource: 'llm',
  popularRepo: {
    name: 'redux',
    description: 'Predictable state container for JavaScript apps',
    url: 'https://github.com/reduxjs/redux',
  },
  sponsorable: true,
  dateRange: 'DAILY',
  rank: 1,
};

export const mockGitHubTrendingHTML = `
<article class="Box-row">
  <h2 class="h3 lh-condensed">
    <a href="/facebook/react">facebook / react</a>
  </h2>
  <p class="col-9 text-gray my-1 pr-4">
    A declarative, efficient, and flexible JavaScript library
  </p>
  <span itemprop="programmingLanguage">JavaScript</span>
  <a class="Link--muted d-inline-block mr-3" href="/facebook/react/stargazers">
    220,500
  </a>
  <span class="d-inline-block float-sm-right">152 stars today</span>
</article>
`;
```

## 8. 覆盖率目标

| 模块 | 行覆盖率 | 分支覆盖率 | 函数覆盖率 |
|------|----------|------------|------------|
| Activities | 85% | 80% | 90% |
| Workflow | 90% | 85% | 95% |
| tRPC Router | 80% | 75% | 85% |
| UI Components | 75% | 70% | 80% |
| **总体** | **80%** | **75%** | **85%** |

## 9. 执行命令

```bash
# 运行所有单元测试
bun test

# 运行特定模块测试
bun test trending

# 运行并生成覆盖率报告
bun test --coverage

# 监视模式
bun test --watch
```
