# Quickstart: Hacker News 热点新闻聚合器

**Date**: 2026-01-05
**Feature**: 005-hackernews-aggregator

## 概述

此功能扩展 GitHub Sentinel，添加 Hacker News 热点新闻聚合能力。假设你已完成 GitHub Sentinel MVP 的基础环境配置。

## 前置要求

- GitHub Sentinel MVP 已部署运行
- Node.js 20+
- Docker & Docker Compose
- PostgreSQL 数据库已就绪
- Temporal Server 已运行

## 1. 切换到功能分支

```bash
git checkout 005-hackernews-aggregator
```

## 2. 更新数据库模型

```bash
# 应用新的 Prisma 模型
npx prisma db push

# 验证新表已创建
npx prisma studio
# 检查: hn_global_settings, hn_fetch_jobs, hacker_news_items
```

## 3. 初始化全局设置

```bash
# 通过 Prisma Studio 或 SQL 创建默认设置
# 或在首次访问时自动创建
```

```sql
-- 可选: 手动插入默认配置
INSERT INTO hn_global_settings (id, fetch_frequency, created_at, updated_at)
VALUES (gen_random_uuid(), 'DAILY', NOW(), NOW());
```

## 4. 验证 API 连接

```bash
# 测试 HN API 可访问性
curl https://hacker-news.firebaseio.com/v0/topstories.json | head -c 100
# 应返回 ID 数组，如 [12345,12346,...]
```

## 5. 重启服务

```bash
# 重启 Node Worker 以加载新的 Activities
pnpm run worker:node

# 重启 Next.js 应用
pnpm dev
```

## 6. 功能验证

### 6.1 访问新闻页面

访问 http://localhost:3000/hacker-news

**预期**:
- 显示空列表（首次使用）
- 显示"立即获取"按钮

### 6.2 手动触发抓取

1. 点击"立即获取"按钮
2. 观察抓取进度
3. 等待完成后刷新页面

**预期**:
- 显示抓取状态（进行中）
- 完成后显示新闻列表

### 6.3 查看 Temporal UI

访问 http://localhost:8233

**预期**:
- 看到 `hnFetchWorkflow` 执行记录
- 可查看各 Activity 执行详情

### 6.4 验证新闻详情

1. 在列表中点击任意新闻
2. 查看详情页

**预期**:
- 显示标题、AI 摘要
- 显示原文内容（如可用）
- 显示原文链接

## 7. 配置定时抓取

### 通过管理界面

1. 访问 /settings 或管理页面
2. 选择抓取频率（每天/每4小时/每8小时）
3. 保存设置

### 通过 Temporal CLI

```bash
# 创建每日抓取 Schedule (02:00)
temporal schedule create \
  --schedule-id hn-daily-fetch \
  --cron '0 2 * * *' \
  --workflow-type hnFetchWorkflow \
  --task-queue node-queue

# 查看 Schedule 列表
temporal schedule list

# 手动触发 Schedule
temporal schedule trigger --schedule-id hn-daily-fetch
```

## 8. 测试搜索功能

1. 在搜索框输入关键词（如 "AI"）
2. 选择时间范围（如"过去 7 天"）
3. 点击搜索

**预期**:
- 返回匹配的新闻列表
- 无结果时显示"未找到相关新闻"

## 9. 监控与调试

### 查看抓取日志

```bash
# Node Worker 日志
docker-compose logs -f worker-node

# 或直接在终端查看
pnpm run worker:node
```

### 检查数据库数据

```bash
npx prisma studio
```

查看表:
- `hacker_news_items`: 抓取的新闻
- `hn_fetch_jobs`: 抓取任务记录
- `hn_global_settings`: 全局配置

### Temporal Workflow 调试

```bash
# 列出最近的工作流
temporal workflow list --query 'WorkflowType="hnFetchWorkflow"'

# 查看工作流详情
temporal workflow show --workflow-id <workflow-id>
```

## 10. 常见问题

### Q: 抓取任务一直显示"进行中"

```bash
# 检查 Node Worker 是否运行
docker-compose ps worker-node

# 重启 Worker
pnpm run worker:node
```

### Q: 原文内容显示"不可用"

这是正常情况，可能原因：
- 付费墙网站
- 网站不可达
- 抓取超时（10秒限制）

系统会保存 HN 原始信息，并在详情页显示"原文不可用"。

### Q: LLM 摘要生成失败

```bash
# 检查 DashScope API Key
echo $DASHSCOPE_API_KEY

# 测试 API 连接
curl https://dashscope.aliyuncs.com/compatible-mode/v1/models \
  -H "Authorization: Bearer $DASHSCOPE_API_KEY"
```

如果 LLM 不可用，系统会使用新闻前 200 字作为摘要。

### Q: 如何重置抓取数据

```sql
-- 清空所有 HN 数据（慎用）
TRUNCATE TABLE hacker_news_items CASCADE;
TRUNCATE TABLE hn_fetch_jobs CASCADE;
```

## 11. 下一步

- 配置生产环境定时抓取
- 设置数据清理策略（30 天保留）
- 添加管理员权限检查
- 优化搜索性能（添加全文索引）

## 相关文档

- [实现计划](./plan.md)
- [数据模型](./data-model.md)
- [API 契约](./contracts/hackerNews.router.ts)
- [技术研究](./research.md)
