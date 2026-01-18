# Data Model: GitHub OAuth Login

**Feature**: 003-wechat-github-auth
**Date**: 2026-01-04
**Status**: Complete

---

## 概述

GitHub OAuth 功能不需要新增数据库表。现有 Prisma schema 已完整支持多 OAuth 提供者场景。本文档记录相关实体和验证规则。

---

## 现有实体（无需修改）

### User

用户基本信息表，已支持 OAuth 用户。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | String | 主键 (cuid) |
| email | String | 唯一邮箱 |
| password | String? | 可选，OAuth 用户无密码 |
| name | String? | 用户名 |
| image | String? | 头像 URL（来自 OAuth 提供者） |
| createdAt | DateTime | 创建时间 |
| updatedAt | DateTime | 更新时间 |

**GitHub 特有说明**:
- `image`: 存储 GitHub `avatar_url`
- `name`: 存储 GitHub `name` 或 `login`

### Account

NextAuth 账号关联表，支持多 OAuth 提供者。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | String | 主键 |
| userId | String | 关联用户 |
| type | String | 账号类型 (oauth/credentials) |
| provider | String | 提供者名称 (google/github) |
| providerAccountId | String | 提供者用户 ID |
| access_token | String? | OAuth access token |
| refresh_token | String? | OAuth refresh token |
| expires_at | Int? | Token 过期时间 |
| scope | String? | 授权范围 |

**约束**:
- `@@unique([provider, providerAccountId])`: 防止同一 OAuth 账号重复关联

**GitHub 特有说明**:
- `provider`: 固定为 `"github"`
- `providerAccountId`: GitHub 用户 ID (数字转字符串)
- `scope`: 值为 `"read:user,user:email"`

---

## TypeScript 接口定义

### GitHub Profile

```typescript
// src/server/auth/types.ts

/**
 * GitHub OAuth Profile
 * 从 GitHub OAuth 返回的用户信息
 */
export interface GitHubProfile {
  /** GitHub 用户 ID (唯一标识) */
  id: number;
  /** GitHub 用户名 */
  login: string;
  /** 邮箱地址（可能为 null，私有邮箱场景） */
  email: string | null;
  /** 用户全名 */
  name: string | null;
  /** 头像 URL */
  avatar_url: string;
  /** HTML 个人主页 URL */
  html_url: string;
}

/**
 * GitHub Email Info
 * 从 /user/emails API 返回的邮箱信息
 */
export interface GitHubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
  visibility: 'private' | 'public' | null;
}
```

### Button Props

```typescript
// src/components/auth/GitHubLoginButton.tsx

export interface GitHubLoginButtonProps {
  /** 登录成功后跳转地址 */
  callbackUrl?: string;
  /** 额外 CSS 类名 */
  className?: string;
  /** 禁用按钮 */
  disabled?: boolean;
  /** 外部控制加载状态 */
  loading?: boolean;
}
```

### Error Messages

```typescript
// src/components/auth/AuthErrorDisplay.tsx

export const ERROR_MESSAGES: Record<string, string> = {
  // 通用 OAuth 错误
  OAuthAccountNotLinked: '此邮箱已注册。请先使用密码登录，再关联第三方账号。',
  OAuthCallbackError: '认证失败，请重试。',
  OAuthSignin: '无法启动登录，请重试。',
  AccessDenied: '访问被拒绝。请重试并授予必要权限。',

  // GitHub 特有错误
  EmailRequired: '需要邮箱地址。请在 GitHub 设置中公开您的邮箱或设置主邮箱。',
  EmailNotVerified: '您的邮箱未验证。请先验证邮箱后重试。',

  Default: '登录时发生错误，请重试。',
};
```

---

## 环境变量 Schema

```typescript
// src/env.js (新增字段)

// GitHub OAuth
AUTH_GITHUB_ID: z
  .string()
  .min(1, 'AUTH_GITHUB_ID is required')
  .optional(),
AUTH_GITHUB_SECRET: z
  .string()
  .min(1, 'AUTH_GITHUB_SECRET is required')
  .optional(),
```

---

## 验证规则

### 登录流程验证

| 阶段 | 验证项 | 失败处理 |
|------|--------|----------|
| OAuth 回调 | 邮箱不为空 | 返回 `EmailRequired` 错误 |
| 账号创建 | providerAccountId 唯一 | 数据库层面拒绝（R2 风险） |
| Session 创建 | userId 有效 | NextAuth 内部处理 |

### 数据完整性

| 规则 | 实现位置 |
|------|----------|
| 邮箱唯一 | Prisma `@@unique` |
| OAuth 账号唯一 | Prisma `@@unique([provider, providerAccountId])` |
| 用户软删除级联 | Prisma `onDelete: Cascade` |

---

## 数据流

```
GitHub OAuth Flow:
┌─────────────────────────────────────────────────────────────┐
│ 1. 用户点击 "使用 GitHub 登录"                                │
│    └─> signIn('github', { callbackUrl: '/dashboard' })      │
├─────────────────────────────────────────────────────────────┤
│ 2. 跳转 GitHub 授权页面                                       │
│    └─> scope: 'read:user user:email'                        │
├─────────────────────────────────────────────────────────────┤
│ 3. GitHub 回调返回 authorization code                        │
│    └─> /api/auth/callback/github                            │
├─────────────────────────────────────────────────────────────┤
│ 4. signIn Callback 验证                                      │
│    └─> 检查 email 是否为空                                    │
│    └─> 检查现有账号关联                                        │
├─────────────────────────────────────────────────────────────┤
│ 5. 创建/更新数据库记录                                         │
│    └─> User: id, email, name, image                         │
│    └─> Account: provider='github', providerAccountId        │
├─────────────────────────────────────────────────────────────┤
│ 6. 生成 JWT Session                                          │
│    └─> token.sub = user.id                                  │
│    └─> token.picture = avatar_url                           │
└─────────────────────────────────────────────────────────────┘
```

---

## 总结

| 项目 | 状态 | 说明 |
|------|------|------|
| 数据库 Schema | ✅ 无需修改 | 现有 Account 表完整支持 |
| TypeScript 接口 | 📝 需添加 | GitHubProfile, GitHubEmail |
| 环境变量 | 📝 需添加 | AUTH_GITHUB_ID, AUTH_GITHUB_SECRET |
| 错误消息 | 📝 需扩展 | EmailRequired, EmailNotVerified |
