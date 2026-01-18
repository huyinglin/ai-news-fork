# Quickstart: GitHub OAuth Login

**Feature**: 003-wechat-github-auth
**Date**: 2026-01-04

---

## 前置条件

1. ✅ 项目已运行 Google OAuth 登录（002-google-auth 已完成）
2. ✅ NextAuth.js v5 已配置
3. ✅ Prisma Account 表已存在

---

## 快速配置步骤

### 1. 创建 GitHub OAuth App

1. 访问 [GitHub Developer Settings](https://github.com/settings/developers)
2. 点击 **"New OAuth App"**
3. 填写信息：

| 字段 | 开发环境值 |
|------|------------|
| Application name | GitHub Sentinel (Dev) |
| Homepage URL | `http://localhost:3000` |
| Authorization callback URL | `http://localhost:3000/api/auth/callback/github` |

4. 点击 **"Register application"**
5. 复制 **Client ID**
6. 点击 **"Generate a new client secret"**，复制 **Client Secret**

### 2. 配置环境变量

```bash
# .env
AUTH_GITHUB_ID="your-github-client-id"
AUTH_GITHUB_SECRET="your-github-client-secret"
```

### 3. 更新 env.js

```typescript
// src/env.js - server 配置中添加
AUTH_GITHUB_ID: z.string().min(1).optional(),
AUTH_GITHUB_SECRET: z.string().min(1).optional(),

// runtimeEnv 中添加
AUTH_GITHUB_ID: process.env.AUTH_GITHUB_ID,
AUTH_GITHUB_SECRET: process.env.AUTH_GITHUB_SECRET,
```

### 4. 添加 GitHub Provider

```typescript
// src/server/auth/config.ts
import GitHub from 'next-auth/providers/github';

export const authConfig = {
  providers: [
    Google({...}),
    // 新增 GitHub Provider
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
      authorization: {
        params: {
          prompt: 'select_account',
          scope: 'read:user user:email',
        },
      },
    }),
    CredentialsProvider({...}),
  ],
  // ... 其他配置
};
```

### 5. 扩展 signIn Callback

```typescript
// src/server/auth/config.ts - callbacks.signIn 中添加
async signIn({ account, profile }) {
  // 现有 Google 处理...

  if (account?.provider === 'github') {
    const githubProfile = profile as GitHubProfile;

    // 检查邮箱是否可用
    if (!githubProfile.email) {
      console.warn('[AUTH] GitHub login: email is private');
      return '/login?error=EmailRequired';
    }

    console.info('[AUTH] GitHub login successful', {
      login: githubProfile.login,
      email: githubProfile.email,
    });
    return true;
  }

  return true;
}
```

### 6. 创建 GitHubLoginButton 组件

```typescript
// src/components/auth/GitHubLoginButton.tsx
'use client';

import { signIn } from 'next-auth/react';
import { useState } from 'react';

export function GitHubLoginButton({ callbackUrl = '/dashboard' }) {
  const [isLoading, setIsLoading] = useState(false);

  return (
    <button
      onClick={async () => {
        setIsLoading(true);
        await signIn('github', { callbackUrl });
      }}
      disabled={isLoading}
    >
      {isLoading ? 'Signing in...' : 'Continue with GitHub'}
    </button>
  );
}
```

### 7. 添加到登录页

```typescript
// src/app/(auth)/login/page.tsx
import { GitHubLoginButton } from '~/components/auth/GitHubLoginButton';

// 在 OAuth 按钮区域添加
<GitHubLoginButton callbackUrl="/dashboard" />
```

### 8. 扩展错误消息

```typescript
// src/components/auth/AuthErrorDisplay.tsx
export const ERROR_MESSAGES = {
  // 现有错误...
  EmailRequired: '需要邮箱地址。请在 GitHub 设置中公开您的邮箱。',
};
```

---

## 测试验证

```bash
# 启动开发服务器
npm run dev

# 访问登录页
open http://localhost:3000/login

# 点击 "使用 GitHub 登录" 按钮
# 授权后应跳转到 Dashboard
```

---

## 故障排除

| 问题 | 解决方案 |
|------|----------|
| "Client ID is required" | 检查 .env 中 AUTH_GITHUB_ID 是否配置 |
| "Callback URL mismatch" | 确认 GitHub OAuth App 回调地址正确 |
| "EmailRequired" 错误 | 提示用户在 GitHub 设置中公开邮箱 |
| 登录后无头像 | 检查 jwt/session callback 是否正确传递 picture |

---

## 相关文件

| 文件 | 作用 |
|------|------|
| `src/env.js` | 环境变量验证 |
| `src/server/auth/config.ts` | NextAuth 配置 |
| `src/components/auth/GitHubLoginButton.tsx` | 登录按钮组件 |
| `src/components/auth/AuthErrorDisplay.tsx` | 错误显示组件 |
| `src/app/(auth)/login/page.tsx` | 登录页面 |
