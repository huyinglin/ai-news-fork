# tRPC Router Contracts: GitHub Sentinel MVP

**Date**: 2026-01-03
**Feature**: 001-github-sentinel-mvp

## Overview

所有 API 通过 tRPC 实现，使用 Zod 进行输入验证。路由分为以下模块：

| Router | 路径 | 说明 |
|--------|------|------|
| auth | `/api/trpc/auth.*` | 用户认证 |
| subscription | `/api/trpc/subscription.*` | 订阅管理 |
| report | `/api/trpc/report.*` | 报告查看 |
| search | `/api/trpc/search.*` | GitHub 搜索 |
| notification | `/api/trpc/notification.*` | 通知管理 |

---

## 1. Auth Router

### auth.register

**Type**: Mutation
**Auth**: Public

```typescript
// Input
const registerInput = z.object({
  email: z.string().email("请输入有效的邮箱地址"),
  password: z
    .string()
    .min(8, "密码至少8位")
    .regex(/[a-zA-Z]/, "密码需包含字母")
    .regex(/[0-9]/, "密码需包含数字"),
  confirmPassword: z.string()
}).refine(data => data.password === data.confirmPassword, {
  message: "两次输入的密码不一致",
  path: ["confirmPassword"]
});

// Output
const registerOutput = z.object({
  success: z.boolean(),
  message: z.string()
});
```

**Error Codes**:
- `EMAIL_EXISTS`: 邮箱已被注册
- `VALIDATION_ERROR`: 输入验证失败

---

### auth.login

**Type**: Mutation
**Auth**: Public

```typescript
// Input
const loginInput = z.object({
  email: z.string().email(),
  password: z.string()
});

// Output
const loginOutput = z.object({
  success: z.boolean(),
  user: z.object({
    id: z.string(),
    email: z.string()
  }).optional()
});
```

**Error Codes**:
- `INVALID_CREDENTIALS`: 邮箱或密码错误

---

### auth.logout

**Type**: Mutation
**Auth**: Protected

```typescript
// Input: None

// Output
const logoutOutput = z.object({
  success: z.boolean()
});
```

---

### auth.me

**Type**: Query
**Auth**: Protected

```typescript
// Input: None

// Output
const meOutput = z.object({
  id: z.string(),
  email: z.string(),
  notifyPref: z.enum(['SITE_ONLY', 'EMAIL_ONLY', 'BOTH', 'NONE']),
  createdAt: z.date()
});
```

---

### auth.updateProfile

**Type**: Mutation
**Auth**: Protected

```typescript
// Input
const updateProfileInput = z.object({
  notifyPref: z.enum(['SITE_ONLY', 'EMAIL_ONLY', 'BOTH', 'NONE']).optional()
});

// Output
const updateProfileOutput = z.object({
  success: z.boolean(),
  user: meOutput
});
```

---

## 2. Subscription Router

### subscription.list

**Type**: Query
**Auth**: Protected

```typescript
// Input
const listInput = z.object({
  status: z.enum(['ACTIVE', 'PAUSED', 'ERROR']).optional(),
  limit: z.number().min(1).max(100).default(20),
  cursor: z.string().optional()
});

// Output
const listOutput = z.object({
  items: z.array(z.object({
    id: z.string(),
    repoUrl: z.string(),
    repoOwner: z.string(),
    repoName: z.string(),
    updateCycle: z.enum(['DAILY', 'WEEKLY']),
    status: z.enum(['ACTIVE', 'PAUSED', 'ERROR']),
    lastFetchedAt: z.date().nullable(),
    createdAt: z.date()
  })),
  nextCursor: z.string().optional()
});
```

---

### subscription.create

**Type**: Mutation
**Auth**: Protected

```typescript
// Input
const createInput = z.object({
  repoUrl: z
    .string()
    .url("请输入有效的URL")
    .regex(
      /^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$/,
      "请输入有效的 GitHub 仓库地址"
    ),
  updateCycle: z.enum(['DAILY', 'WEEKLY']).default('WEEKLY')
});

// Output
const createOutput = z.object({
  success: z.boolean(),
  subscription: z.object({
    id: z.string(),
    repoUrl: z.string(),
    repoOwner: z.string(),
    repoName: z.string(),
    updateCycle: z.enum(['DAILY', 'WEEKLY']),
    status: z.enum(['ACTIVE', 'PAUSED', 'ERROR']),
    createdAt: z.date()
  })
});
```

**Error Codes**:
- `DUPLICATE_SUBSCRIPTION`: 该仓库已在订阅列表中
- `REPO_NOT_FOUND`: 仓库不存在或非公开仓库
- `SUBSCRIPTION_LIMIT`: 已达到订阅上限

---

### subscription.update

**Type**: Mutation
**Auth**: Protected

```typescript
// Input
const updateInput = z.object({
  id: z.string(),
  updateCycle: z.enum(['DAILY', 'WEEKLY']).optional(),
  status: z.enum(['ACTIVE', 'PAUSED']).optional()
});

// Output
const updateOutput = z.object({
  success: z.boolean(),
  subscription: subscriptionOutput
});
```

**Error Codes**:
- `NOT_FOUND`: 订阅不存在
- `FORBIDDEN`: 无权限操作此订阅

---

### subscription.delete

**Type**: Mutation
**Auth**: Protected

```typescript
// Input
const deleteInput = z.object({
  id: z.string()
});

// Output
const deleteOutput = z.object({
  success: z.boolean()
});
```

**Error Codes**:
- `NOT_FOUND`: 订阅不存在
- `FORBIDDEN`: 无权限操作此订阅

---

### subscription.triggerUpdate

**Type**: Mutation
**Auth**: Protected

```typescript
// Input
const triggerUpdateInput = z.object({
  id: z.string()
});

// Output
const triggerUpdateOutput = z.object({
  success: z.boolean(),
  workflowId: z.string(), // Temporal Workflow ID
  message: z.string()
});
```

**Error Codes**:
- `NOT_FOUND`: 订阅不存在
- `ALREADY_RUNNING`: 该订阅正在更新中

---

### subscription.getStatus

**Type**: Query
**Auth**: Protected

```typescript
// Input
const getStatusInput = z.object({
  id: z.string()
});

// Output
const getStatusOutput = z.object({
  id: z.string(),
  status: z.enum(['IDLE', 'FETCHING', 'ANALYZING', 'COMPLETED', 'FAILED']),
  progress: z.number().min(0).max(100).optional(),
  lastUpdated: z.date().optional(),
  error: z.string().optional()
});
```

---

## 3. Report Router

### report.list

**Type**: Query
**Auth**: Protected

```typescript
// Input
const listInput = z.object({
  subscriptionId: z.string().optional(), // 筛选特定订阅的报告
  limit: z.number().min(1).max(50).default(10),
  cursor: z.string().optional()
});

// Output
const listOutput = z.object({
  items: z.array(z.object({
    id: z.string(),
    title: z.string(),
    summary: z.string().nullable(),
    repoName: z.string(),
    createdAt: z.date()
  })),
  nextCursor: z.string().optional()
});
```

---

### report.getById

**Type**: Query
**Auth**: Protected

```typescript
// Input
const getByIdInput = z.object({
  id: z.string()
});

// Output
const getByIdOutput = z.object({
  id: z.string(),
  title: z.string(),
  content: z.string(), // Markdown
  summary: z.string().nullable(),
  repoName: z.string(),
  repoUrl: z.string(),
  periodStart: z.date(),
  periodEnd: z.date(),
  createdAt: z.date()
});
```

**Error Codes**:
- `NOT_FOUND`: 报告不存在
- `FORBIDDEN`: 无权限查看此报告

---

### report.generate

**Type**: Mutation
**Auth**: Protected

```typescript
// Input
const generateInput = z.object({
  subscriptionIds: z.array(z.string()).min(1).max(10)
});

// Output
const generateOutput = z.object({
  success: z.boolean(),
  workflowId: z.string(),
  message: z.string()
});
```

**Error Codes**:
- `NO_UPDATES`: 所选订阅在当前周期内无更新

---

## 4. Search Router

### search.repositories

**Type**: Query
**Auth**: Protected

```typescript
// Input
const searchInput = z.object({
  query: z.string().min(2, "搜索关键词至少2个字符").max(100),
  page: z.number().min(1).default(1),
  perPage: z.number().min(1).max(30).default(10)
});

// Output
const searchOutput = z.object({
  items: z.array(z.object({
    id: z.number(),
    fullName: z.string(), // owner/repo
    description: z.string().nullable(),
    url: z.string(),
    stars: z.number(),
    language: z.string().nullable(),
    updatedAt: z.date(),
    isSubscribed: z.boolean() // 当前用户是否已订阅
  })),
  totalCount: z.number(),
  hasMore: z.boolean()
});
```

**Error Codes**:
- `RATE_LIMIT`: GitHub API 请求频率超限

---

## 5. Notification Router

### notification.list

**Type**: Query
**Auth**: Protected

```typescript
// Input
const listInput = z.object({
  unreadOnly: z.boolean().default(false),
  limit: z.number().min(1).max(50).default(20),
  cursor: z.string().optional()
});

// Output
const listOutput = z.object({
  items: z.array(z.object({
    id: z.string(),
    type: z.enum(['SITE', 'EMAIL']),
    status: z.enum(['PENDING', 'SENT', 'FAILED', 'READ']),
    reportId: z.string(),
    reportTitle: z.string(),
    createdAt: z.date()
  })),
  nextCursor: z.string().optional(),
  unreadCount: z.number()
});
```

---

### notification.markAsRead

**Type**: Mutation
**Auth**: Protected

```typescript
// Input
const markAsReadInput = z.object({
  ids: z.array(z.string()).min(1).max(100)
});

// Output
const markAsReadOutput = z.object({
  success: z.boolean(),
  updatedCount: z.number()
});
```

---

### notification.markAllAsRead

**Type**: Mutation
**Auth**: Protected

```typescript
// Input: None

// Output
const markAllAsReadOutput = z.object({
  success: z.boolean(),
  updatedCount: z.number()
});
```

---

## Error Response Format

所有错误遵循 tRPC 标准格式：

```typescript
interface TRPCError {
  code: string;        // 错误代码
  message: string;     // 用户友好的错误消息
  data?: {
    httpStatus: number;
    path: string;      // 路由路径
    stack?: string;    // 开发环境堆栈
  }
}
```

### 通用错误代码

| Code | HTTP Status | 说明 |
|------|-------------|------|
| UNAUTHORIZED | 401 | 未登录 |
| FORBIDDEN | 403 | 无权限 |
| NOT_FOUND | 404 | 资源不存在 |
| BAD_REQUEST | 400 | 请求参数错误 |
| INTERNAL_SERVER_ERROR | 500 | 服务器内部错误 |
| TOO_MANY_REQUESTS | 429 | 请求过于频繁 |
