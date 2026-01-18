# 风险分析: GitHub OAuth Login

**Feature**: 003-wechat-github-auth
**Date**: 2025-01-04
**Status**: Draft

---

## 一、风险识别与解决方案

### 🔴 高风险

| ID | 风险 | 影响 | 可能性 | 解决方案 | 对应需求 |
|----|------|------|--------|----------|----------|
| R1 | **账号劫持 - 未验证邮箱** | 攻击者用受害者邮箱创建 GitHub 账号登录获取账户 | 低 | FR-003 要求验证邮箱已验证；拒绝未验证邮箱登录 | FR-003 |
| R2 | **重复账号创建** | 同一 GitHub 用户多次登录创建多个账号 | 中 | 使用 `providerAccountId` (GitHub User ID) 作为唯一标识；Account 表 `@@unique([provider, providerAccountId])` | FR-009 |
| R3 | **OAuth Callback 重放攻击** | 攻击者截获 callback URL 重放获取 session | 中 | NextAuth.js 内置 state 参数验证 + PKCE；authorization code 单次使用 | - |

### 🟡 中风险

| ID | 风险 | 影响 | 可能性 | 解决方案 | 对应需求 |
|----|------|------|--------|----------|----------|
| R4 | **Redirect URI 配置错误** | 开发/生产环境不匹配导致登录失败 | 高 | 文档明确记录所有环境 URI；env.js 使用 Zod schema 验证格式 | - |
| R5 | **GitHub Token 泄露** | Access token 从数据库泄露用于调用 GitHub API | 中 | Token 仅用于认证，不额外调用 GitHub API；数据库访问控制 | - |
| R6 | **Session Fixation** | 攻击者固定 session ID 让用户使用 | 低 | NextAuth.js 登录成功后自动轮换 session；JWT 无状态 session | - |
| R7 | **CSRF on OAuth Flow** | 跨站请求伪造发起 OAuth | 中 | NextAuth.js 内置 CSRF token；state 参数验证 | - |
| R8 | **GitHub 私有邮箱问题** | GitHub 用户隐藏邮箱导致无法获取 | 高 | 请求 `user:email` scope 获取主邮箱；提示用户公开邮箱 | FR-004 |

### 🟢 低风险

| ID | 风险 | 影响 | 可能性 | 解决方案 | 对应需求 |
|----|------|------|--------|----------|----------|
| R9 | **GitHub API 限流** | 高并发登录被 GitHub 限制 | 低 | OAuth 流量相对较小；监控 429 响应；指数退避重试 | - |
| R10 | **网络中断导致 Callback 失败** | 用户卡在授权页面 | 中 | 显示友好错误信息 + 重试按钮；设置合理超时 | FR-008 |
| R11 | **用户取消授权** | OAuth 流程被用户中止 | 高 | 返回登录页显示友好提示（预期行为） | Edge Case |

---

## 二、GitHub 特有风险分析

### R8 详解：GitHub 私有邮箱问题

**问题描述**：
- GitHub 用户可以将邮箱设置为私有
- 默认情况下 OAuth 可能无法获取用户邮箱
- 与 Google OAuth 不同，GitHub 邮箱获取需要额外处理

**解决方案**：

```typescript
// GitHub OAuth 配置需要请求 user:email scope
GitHub({
  clientId: process.env.AUTH_GITHUB_ID,
  clientSecret: process.env.AUTH_GITHUB_SECRET,
  authorization: {
    params: {
      scope: 'read:user user:email', // 请求邮箱权限
    },
  },
})
```

**邮箱获取逻辑**：
1. 首先尝试从 profile 获取 email
2. 如果为空，调用 `/user/emails` API 获取主邮箱
3. 选择 `primary: true` 且 `verified: true` 的邮箱

### 账号关联冲突场景

| 场景 | 现有账号 | GitHub 邮箱 | 处理方式 |
|------|----------|-------------|----------|
| 新用户 | 无 | 任意 | 创建新 User + Account |
| 已有密码用户 | email@example.com | email@example.com | 关联 Account 到现有 User |
| 已有 Google 用户 | email@example.com | email@example.com | 关联 Account 到现有 User |
| 邮箱冲突 | user1@example.com | user2@example.com (私有) | 使用 GitHub 公开邮箱或报错 |

---

## 三、安全检查清单

```text
[ ] FR-003: 验证 GitHub email 已验证
[ ] 请求 user:email scope 获取邮箱
[ ] 使用 HTTPS（生产环境强制）
[ ] OAuth state 参数验证（NextAuth.js 内置）
[ ] PKCE 支持（NextAuth.js v5 默认启用）
[ ] CSRF 保护（NextAuth.js 内置）
[ ] Session 过期策略 (7 days)
[ ] 安全的 cookie 配置 (httpOnly, secure, sameSite)
[ ] 处理 GitHub 私有邮箱场景
[ ] 添加 GitHub 登录相关日志
```

---

## 四、环境变量配置

### 必需配置

```bash
# .env
AUTH_GITHUB_ID="your-github-client-id"
AUTH_GITHUB_SECRET="your-github-client-secret"
```

### GitHub OAuth App 设置

| 字段 | 开发环境 | 生产环境 |
|------|----------|----------|
| Homepage URL | `http://localhost:3000` | `https://your-domain.com` |
| Authorization callback URL | `http://localhost:3000/api/auth/callback/github` | `https://your-domain.com/api/auth/callback/github` |

### Zod 验证 Schema

```typescript
// src/env.js
AUTH_GITHUB_ID: z
  .string()
  .min(1, 'AUTH_GITHUB_ID is required'),
AUTH_GITHUB_SECRET: z
  .string()
  .min(1, 'AUTH_GITHUB_SECRET is required'),
```

---

## 五、接口契约

### 5.1 NextAuth GitHub Provider 配置

```typescript
// src/server/auth/config.ts
import GitHub from 'next-auth/providers/github';

interface GitHubProfile {
  id: number;           // GitHub User ID (唯一标识)
  login: string;        // GitHub username
  email: string | null; // 可能为 null（私有邮箱）
  name: string | null;
  avatar_url: string;
}

GitHub({
  clientId: process.env.AUTH_GITHUB_ID,
  clientSecret: process.env.AUTH_GITHUB_SECRET,
  authorization: {
    params: {
      prompt: 'select_account', // 每次显示账号选择
      scope: 'read:user user:email',
    },
  },
})
```

### 5.2 signIn Callback 处理

```typescript
async signIn({ account, profile }) {
  if (account?.provider === 'github') {
    const githubProfile = profile as GitHubProfile;

    // R8: 处理私有邮箱
    if (!githubProfile.email) {
      console.warn('[AUTH] GitHub login: email is private', {
        login: githubProfile.login,
      });
      // 可选：拒绝登录或使用 login@users.noreply.github.com
      return '/login?error=EmailRequired';
    }

    // R1: 验证邮箱（GitHub 不提供 email_verified，需要通过 API 检查）
    // NextAuth 默认处理：通过 /user/emails 获取 verified 邮箱

    console.info('[AUTH] GitHub login successful', {
      login: githubProfile.login,
      email: githubProfile.email,
      provider: 'github',
    });

    return true;
  }
  return true;
}
```

### 5.3 GitHubLoginButton 组件

```typescript
// src/components/auth/GitHubLoginButton.tsx

interface GitHubLoginButtonProps {
  callbackUrl?: string;  // 默认 '/dashboard'
  className?: string;
  disabled?: boolean;
}

export function GitHubLoginButton(props: GitHubLoginButtonProps): JSX.Element;
```

### 5.4 错误消息扩展

```typescript
// src/components/auth/AuthErrorDisplay.tsx

export const ERROR_MESSAGES: Record<string, string> = {
  // 现有错误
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

## 六、测试矩阵

| 场景 | 输入 | 预期输出 | 覆盖风险 |
|------|------|----------|----------|
| 新用户 GitHub 登录 | 有效 GitHub 账号 | 创建 User + Account，重定向 Dashboard | R1, R2 |
| 已有用户 GitHub 登录 | 匹配邮箱的 GitHub 账号 | 关联 Account，登录现有账户 | FR-005 |
| 私有邮箱用户登录 | GitHub 邮箱设为私有 | 获取主邮箱或显示 EmailRequired 错误 | R8 |
| 未验证邮箱登录 | GitHub 邮箱未验证 | 拒绝登录，显示错误 | R1 |
| 用户取消授权 | 点击 GitHub 取消 | 返回登录页，显示提示 | R11 |
| 重复 GitHub 登录 | 同一 GitHub 账号多次 | 登录同一账户，无重复 | R2 |
| OAuth 重放攻击 | 重放旧 callback URL | 拒绝，code 已使用 | R3 |
| CSRF 攻击 | 伪造 OAuth 请求 | 拒绝，state 不匹配 | R7 |

---

## 七、监控与告警

### 关键指标

| 指标 | 阈值 | 告警级别 |
|------|------|----------|
| GitHub 登录成功率 | < 95% | P1 |
| 登录响应时间 p95 | > 5s | P2 |
| 私有邮箱错误率 | > 10% | P2 |
| OAuth 错误率 | > 5% | P2 |

### 日志事件

```typescript
{
  event: 'github_auth_success' | 'github_auth_failed' | 'github_email_private',
  userId?: string,
  login: string,      // GitHub username
  email?: string,
  provider: 'github',
  error?: string,
  timestamp: Date,
}
```

---

## 八、回滚计划

如果 GitHub OAuth 出现问题：

1. **快速回滚**: 在 `authConfig.providers` 中注释掉 GitHub provider
2. **用户影响**: 仅 GitHub 登录不可用，密码/Google 登录不受影响
3. **数据保留**: User 和 Account 记录保留，恢复后可继续使用
4. **通知**: 登录页隐藏 GitHub 按钮或显示"GitHub 登录暂时不可用"

```typescript
// 紧急回滚配置
export const authConfig = {
  providers: [
    Google({...}),
    // GitHub({...}),  // 注释掉禁用
    CredentialsProvider({...}),
  ],
};
```

---

## 九、风险解决方案总结

| 风险ID | 解决方案 | 实现位置 | 验证方式 |
|--------|----------|----------|----------|
| R1 | 验证邮箱已验证 | signIn callback | E2E 测试 |
| R2 | `@@unique([provider, providerAccountId])` | prisma/schema.prisma | 已存在 |
| R3 | NextAuth state + PKCE | 内置 | E2E 测试 |
| R4 | Zod schema + 文档 | src/env.js | 启动时验证 |
| R5 | 不额外使用 token | 架构设计 | Code Review |
| R6 | JWT session | NextAuth 配置 | 已实现 |
| R7 | CSRF token | 内置 | E2E 测试 |
| R8 | 请求 user:email scope | GitHub provider 配置 | E2E 测试 |
| R9 | 监控 + 重试 | 日志系统 | 监控仪表板 |
| R10 | 错误提示 + 重试按钮 | AuthErrorDisplay | E2E 测试 |
| R11 | 友好提示 | AuthErrorDisplay | E2E 测试 |
