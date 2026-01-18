# Quickstart: GitHub Sentinel MVP

**Date**: 2026-01-03
**Feature**: 001-github-sentinel-mvp

## 前置要求

- Node.js 20+
- Python 3.10+
- Docker & Docker Compose
- pnpm (推荐) 或 npm

## 1. 克隆并安装依赖

```bash
# 克隆项目
git clone https://github.com/your-org/github-sentinel.git
cd github-sentinel

# 安装 Node.js 依赖
pnpm install

# 安装 Python 依赖
cd src/workers/python
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
cd ../../..
```

## 2. 配置环境变量

```bash
# 复制示例配置
cp .env.example .env
```

编辑 `.env` 文件：

```env
# 数据库
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/github_sentinel"

# NextAuth
NEXTAUTH_SECRET="your-secret-key-here"
NEXTAUTH_URL="http://localhost:3000"

# GitHub API
GITHUB_TOKEN="ghp_your_personal_access_token"

# 阿里云百炼 (AI)
DASHSCOPE_API_KEY="sk-your-api-key"

# Temporal
TEMPORAL_ADDRESS="localhost:7233"

# 邮件 (可选，开发环境可跳过)
SMTP_HOST="smtp.example.com"
SMTP_PORT="587"
SMTP_USER="your-email@example.com"
SMTP_PASS="your-password"

# 应用 URL
APP_URL="http://localhost:3000"
```

### 获取 GitHub Token

1. 访问 https://github.com/settings/tokens
2. 点击 "Generate new token (classic)"
3. 选择 `repo` (read only) 权限
4. 复制生成的 token

### 获取阿里云百炼 API Key

1. 访问 https://dashscope.console.aliyun.com/
2. 创建 API Key
3. 复制 Key

## 3. 启动开发环境

```bash
# 使用 Docker Compose 启动所有服务
docker-compose up -d

# 查看服务状态
docker-compose ps
```

这将启动：
- PostgreSQL (端口 5432)
- Temporal Server (端口 7233)
- Temporal UI (端口 8233)

## 4. 初始化数据库

```bash
# 应用 Prisma 迁移
npx prisma db push

# (可选) 打开 Prisma Studio 查看数据
npx prisma studio
```

## 5. 启动应用

需要在多个终端中分别启动：

### 终端 1: Next.js 应用

```bash
pnpm dev
```

访问 http://localhost:3000

### 终端 2: Node.js Worker

```bash
pnpm run worker:node
```

### 终端 3: Python Worker

```bash
cd src/workers/python
source venv/bin/activate
python worker.py
```

## 6. 验证安装

### 检查 Temporal UI

访问 http://localhost:8233，应能看到 Temporal Web UI。

### 测试工作流

```bash
# 使用 Temporal CLI 测试
temporal workflow execute \
  --type githubSentinelWorkflow \
  --task-queue node-queue \
  --input '{"subscriptionId":"test","repoOwner":"facebook","repoName":"react","periodStart":"2026-01-01","periodEnd":"2026-01-03"}'
```

## 7. 常用命令

```bash
# 启动所有服务
docker-compose up -d

# 停止所有服务
docker-compose down

# 查看日志
docker-compose logs -f

# 重新生成 Prisma Client
npx prisma generate

# 运行测试
pnpm test

# 运行 lint
pnpm lint

# 格式化代码
pnpm format
```

## 8. 项目结构概览

```
github-sentinel/
├── src/
│   ├── app/              # Next.js 页面
│   ├── components/       # React 组件
│   ├── server/           # tRPC 路由
│   ├── temporal/         # Workflow 定义
│   └── workers/
│       ├── node/         # Node.js Worker
│       └── python/       # Python Worker
├── prisma/
│   └── schema.prisma     # 数据库模型
├── tests/                # 测试文件
├── docker-compose.yml    # Docker 编排
└── .env                  # 环境变量
```

## 9. 开发流程

1. **修改数据模型**: 编辑 `prisma/schema.prisma`，然后运行 `npx prisma db push`
2. **添加 tRPC 路由**: 在 `src/server/api/routers/` 中添加新路由
3. **添加 Workflow**: 在 `src/temporal/workflows.ts` 中定义
4. **添加 Activity**: 在 `src/workers/node/activities/` 或 `src/workers/python/activities/` 中实现
5. **添加页面**: 在 `src/app/` 中创建新的 Next.js 页面

## 10. 故障排除

### Temporal 连接失败

```bash
# 确保 Temporal 服务已启动
docker-compose ps temporal

# 重启 Temporal
docker-compose restart temporal
```

### 数据库连接失败

```bash
# 检查 PostgreSQL 状态
docker-compose ps postgres

# 查看日志
docker-compose logs postgres
```

### Python Worker 启动失败

```bash
# 确保虚拟环境已激活
source src/workers/python/venv/bin/activate

# 重新安装依赖
pip install -r src/workers/python/requirements.txt
```

## 下一步

- 阅读 [架构文档](../docs/instructions.md)
- 查看 [API 契约](./contracts/trpc-routers.md)
- 查看 [数据模型](./data-model.md)
