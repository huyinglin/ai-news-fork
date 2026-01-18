# GitHub Sentinel

一个面向开发者的开源 AI Agent 平台。它编排自主代理来获取 GitHub 更新、执行 AI 分析，并使用"人在回路"（Human-in-the-Loop）工作流生成简化的报告。

## 功能特性

### 认证与用户管理
- 邮箱/密码认证，带密码强度验证
- Google OAuth 2.0 集成，支持账户关联
- 用户资料和通知偏好管理
- 基于 JWT 的会话管理（7 天过期）

### 订阅管理
- 通过 URL 订阅 GitHub 仓库
- 每日和每周更新周期选项
- 暂停/恢复订阅
- 手动触发按需更新
- 防止重复订阅
- 订阅统计和状态跟踪

### 仓库搜索
- 实时 GitHub 仓库搜索
- 搜索结果中的订阅状态指示器
- 使用令牌池进行速率限制管理

### 报告与分析
- 仓库更新的 AI 生成分析报告
- Markdown 格式报告内容
- 按订阅筛选报告
- 软删除，保留 30 天

### 通知
- 双重通知渠道：应用内（SITE）和邮件（EMAIL）
- 未读通知徽章，支持快速查看
- 用户可配置的通知偏好（仅应用内、仅邮件、两者、无）
- 标记为已读功能（单个或批量）

### 仪表板
- 概览统计（订阅、更新、报告、通知）
- 最近活动动态
- 快速访问关键功能

### Temporal 工作流（编排）
- `githubSentinelWorkflow` - 订阅处理的主工作流（获取 → 分析 → 保存 → 通知）
- `processDailyUpdates` / `processWeeklyUpdates` - 带并发控制的计划批量处理
- `cleanupReports` - 自动化报告清理工作流
- 确定性抖动用于负载分配
- 带自动状态更新的错误处理

### Worker 活动（Node.js）
- GitHub 数据获取（提交、议题、PR）
- 仓库验证
- 通过 Prisma 进行数据库操作
- 带 HTML 模板的邮件通知
- GitHub 令牌池用于速率限制管理

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | Next.js 16+ (App Router), React, TypeScript, Tailwind CSS |
| API | tRPC（类型安全的客户端-服务器通信） |
| 认证 | NextAuth.js v5（凭证 + Google OAuth） |
| 编排 | Temporal.io |
| 数据库 | PostgreSQL + Prisma ORM |
| 包管理器 | Bun 1.3.5 |
| 代码检查/格式化 | Biome 2.x |

## 项目结构

```
src/
├── app/                  # Next.js 页面（UI）
│   ├── (auth)/           # 认证页面（登录、注册）
│   ├── dashboard/        # 用户仪表板
│   ├── subscriptions/    # 订阅管理
│   ├── reports/          # 报告查看
│   ├── notifications/    # 通知中心
│   ├── search/           # 仓库搜索
│   └── settings/         # 用户设置
├── components/           # 可复用的 UI 组件
├── server/               # T3 后端
│   ├── api/routers/      # tRPC 路由器
│   ├── auth/             # NextAuth 配置
│   └── temporal-client.ts
├── temporal/             # 工作流定义
│   ├── workflows.ts      # TypeScript 工作流
│   └── interfaces.ts     # 共享类型
└── workers/              # Worker 实现
    ├── node/             # Node.js Worker 和活动
    └── python/           # Python Worker（AI/数据）
```

## 快速开始

### 前置要求
- Node.js 20+
- Bun 1.3+
- PostgreSQL
- Temporal Server

### 开发

```bash
# 安装依赖
bun install

# 设置环境变量
cp .env.example .env

# 运行数据库迁移
bunx prisma db push

# 启动 Temporal 开发服务器（在单独的终端中）
temporal server start-dev

# 启动开发服务器
bun run dev
```

### 环境变量

查看 `.env.example` 了解所需配置：
- 数据库连接（DATABASE_URL）
- NextAuth 配置（AUTH_SECRET, AUTH_URL）
- Google OAuth 凭证（AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET）
- GitHub 令牌（GITHUB_TOKENS）

## 数据库模型

- **User** - 带资料和偏好的用户账户
- **Subscription** - 带周期和状态的仓库订阅
- **RepositoryUpdate** - 原始 GitHub 数据快照
- **Report** - AI 生成的分析报告
- **Notification** - 通知记录
- **Account/Session** - NextAuth OAuth 和会话数据

## 许可证

开源
