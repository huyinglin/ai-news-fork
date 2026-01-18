# 风险分析与接口契约: Google Account Login

**Feature**: 002-google-auth
**Date**: 2026-01-04
**Status**: Complete

---

## 一、风险识别与解决方案

### 🔴 高风险

| ID | 风险 | 影响 | 可能性 | 解决方案 |
|----|------|------|--------|----------|
| R1 | **账号劫持 - 恶意邮箱匹配** | 攻击者用受害者邮箱创建 Google 账号，登录后获取受害者账户 | 低 | FR-009 要求验证 `email_verified === true`；Google 不允许未验证邮箱 |
| R2 | **重复账号创建** | 同一 Google 用户多次登录创建多个账号 | 中 | 使用 `providerAccountId` (Google UID) 作为唯一标识，非 email；Account 表有 `@@unique([provider, providerAccountId])` |
| R3 | **OAuth Callback 重放攻击** | 攻击者截获 callback URL 重放获取 session | 中 | NextAuth.js 内置 state 参数验证 + PKCE；authorization code 单次使用 |

### 🟡 中风险

| ID | 风险 | 影响 | 可能性 | 解决方案 |
|----|------|------|--------|----------|
| R4 | **Redirect URI 配置错误** | 开发/生产环境不匹配导致登录失败 | 高 | quickstart.md 明确记录所有环境的 URI；env 验证 Zod schema 强制格式 |
| R5 | **Token 泄露** | Access/refresh token 从数据库泄露 | 低 | Token 仅用于认证，不用于调用 Google API；数据库访问控制；可考虑加密存储 |
| R6 | **Session Fixation** | 攻击者固定 session ID 让用户使用 | 低 | NextAuth.js 在登录成功后自动轮换 session；使用 JWT 无状态 session |
| R7 | **CSRF on OAuth Flow** | 跨站请求伪造发起 OAuth | 中 | NextAuth.js 内置 CSRF token；state 参数验证 |

### 🟢 低风险

| ID | 风险 | 影响 | 可能性 | 解决方案 |
|----|------|------|--------|----------|
| R8 | **Google API 限流** | 高并发登录被 Google 限制 | 低 | OAuth 流量相对较小；指数退避重试；监控 429 响应 |
| R9 | **网络中断导致 Callback 失败** | 用户卡在授权页面 | 中 | 显示友好错误信息 + 重试按钮；设置合理超时 |
| R10 | **用户取消授权** | OAuth 流程被用户中止 | 高 | 静默返回登录页，不显示错误（预期行为） |

---

## 二、安全检查清单

```text
[x] FR-009: 验证 Google email 已验证 (email_verified === true)
[x] 使用 HTTPS（生产环境强制）
[x] OAuth state 参数验证（NextAuth.js 内置）
[x] PKCE 支持（NextAuth.js v5 默认启用）
[x] CSRF 保护（NextAuth.js 内置）
[x] Session 过期策略 (7 days, SC-005)
[x] 安全的 cookie 配置 (httpOnly, secure, sameSite)
[ ] Token 加密存储（可选增强）
[ ] 登录尝试频率限制（可选增强）
```

---

## 三、接口契约

### 3.1 NextAuth.js 配置接口

```typescript
// src/server/auth/config.ts

import type { NextAuthConfig } from 'next-auth';
import Google from 'next-auth/providers/google';

interface GoogleProfile {
  sub: string;           // Google User ID (唯一标识)
  email: string;
  email_verified: boolean;
  name?: string;
  picture?: string;
  given_name?: string;
  family_name?: string;
  locale?: string;
}

export const authConfig: NextAuthConfig = {
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      // 可选: 请求 refresh token
      // authorization: { params: { access_type: 'offline', prompt: 'consent' } }
    }),
    // ... existing CredentialsProvider
  ],

  callbacks: {
    /**
     * signIn 回调 - 验证 Google 邮箱已验证
     * @returns true 允许登录, false 拒绝
     */
    async signIn({ account, profile }) {
      if (account?.provider === 'google') {
        const googleProfile = profile as GoogleProfile;
        // FR-009: 必须验证邮箱
        if (!googleProfile.email_verified) {
          return '/login?error=EmailNotVerified';
        }
        return true;
      }
      return true;
    },

    /**
     * jwt 回调 - 在 token 中包含用户 ID
     */
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
      }
      return token;
    },

    /**
     * session 回调 - 在 session 中包含用户 ID 和头像
     */
    session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.sub!;
        // 可选: session.user.image = token.picture
      }
      return session;
    },
  },

  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60, // 7 days (SC-005)
  },

  pages: {
    signIn: '/login',
    error: '/login',
  },

  trustHost: true,
};
```

### 3.2 环境变量契约

```typescript
// src/env.js (Zod schema extension)

import { z } from 'zod';

export const googleOAuthSchema = z.object({
  AUTH_GOOGLE_ID: z
    .string()
    .min(1, 'AUTH_GOOGLE_ID is required')
    .regex(
      /\.apps\.googleusercontent\.com$/,
      'Must be a valid Google OAuth Client ID'
    ),
  AUTH_GOOGLE_SECRET: z
    .string()
    .min(1, 'AUTH_GOOGLE_SECRET is required'),
});

// 验证失败时的错误示例:
// ❌ AUTH_GOOGLE_ID="invalid" → "Must be a valid Google OAuth Client ID"
// ❌ AUTH_GOOGLE_SECRET="" → "AUTH_GOOGLE_SECRET is required"
```

### 3.3 GoogleLoginButton 组件接口

```typescript
// src/components/auth/GoogleLoginButton.tsx

interface GoogleLoginButtonProps {
  /** 登录成功后的重定向 URL，默认 '/dashboard' */
  callbackUrl?: string;
  /** 额外的 CSS 类名 */
  className?: string;
  /** 禁用状态 */
  disabled?: boolean;
}

/**
 * 使用示例:
 * <GoogleLoginButton />
 * <GoogleLoginButton callbackUrl="/onboarding" />
 * <GoogleLoginButton disabled={isLoading} />
 */
export function GoogleLoginButton(props: GoogleLoginButtonProps): JSX.Element;
```

### 3.4 AuthErrorDisplay 组件接口

```typescript
// src/components/auth/AuthErrorDisplay.tsx

interface AuthErrorDisplayProps {
  /** NextAuth 错误代码，从 URL query 获取 */
  error?: string | null;
}

/**
 * 错误代码到用户友好消息的映射
 */
export const ERROR_MESSAGES: Record<string, string> = {
  OAuthAccountNotLinked: '此邮箱已注册。请先使用密码登录，再关联 Google 账号。',
  OAuthCallbackError: '认证失败，请重试。',
  OAuthSignin: '无法启动 Google 登录，请重试。',
  EmailNotVerified: '您的 Google 邮箱未验证。请先在 Google 中验证邮箱。',
  AccessDenied: '访问被拒绝。请重试并授予必要权限。',
  Default: '登录时发生错误，请重试。',
};

/**
 * 使用示例:
 * const searchParams = useSearchParams();
 * <AuthErrorDisplay error={searchParams.get('error')} />
 */
export function AuthErrorDisplay(props: AuthErrorDisplayProps): JSX.Element | null;
```

### 3.5 数据库模型契约

```prisma
// prisma/schema.prisma

model User {
  id         String           @id @default(cuid())
  email      String           @unique
  password   String?          // 可选: OAuth 用户可能没有密码
  name       String?
  image      String?          // Google 头像 URL (FR-010)
  notifyPref NotifyPreference @default(BOTH)
  createdAt  DateTime         @default(now())
  updatedAt  DateTime         @updatedAt

  accounts      Account[]
  sessions      Session[]
  subscriptions Subscription[]
  reports       Report[]
  notifications Notification[]

  @@map("users")
}

model Account {
  id                       String  @id @default(cuid())
  userId                   String
  type                     String  // "oauth" | "oidc" | "credentials"
  provider                 String  // "google" | "credentials"
  providerAccountId        String  // Google User ID (sub)
  refresh_token            String? @db.Text
  access_token             String? @db.Text
  expires_at               Int?
  token_type               String?
  scope                    String?
  id_token                 String? @db.Text
  session_state            String?
  refresh_token_expires_in Int?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])  // 防止重复账号 (R2)
  @@map("accounts")
}
```

### 3.6 OAuth 流程序列图

```
┌──────┐     ┌─────────┐     ┌──────────┐     ┌──────────┐     ┌────────┐
│ User │     │ Browser │     │ NextAuth │     │  Google  │     │   DB   │
└──┬───┘     └────┬────┘     └────┬─────┘     └────┬─────┘     └───┬────┘
   │              │               │                │               │
   │ Click Login  │               │                │               │
   │──────────────>               │                │               │
   │              │               │                │               │
   │              │ GET /api/auth/signin/google    │               │
   │              │───────────────>                │               │
   │              │               │                │               │
   │              │ 302 Redirect to Google         │               │
   │              │<───────────────                │               │
   │              │               │                │               │
   │              │ GET /oauth/authorize           │               │
   │              │────────────────────────────────>               │
   │              │               │                │               │
   │   Consent    │               │                │               │
   │<─────────────                │                │               │
   │              │               │                │               │
   │   Approve    │               │                │               │
   │──────────────>               │                │               │
   │              │               │                │               │
   │              │ 302 Redirect with code         │               │
   │              │<────────────────────────────────               │
   │              │               │                │               │
   │              │ GET /api/auth/callback/google?code=xxx         │
   │              │───────────────>                │               │
   │              │               │                │               │
   │              │               │ POST /token    │               │
   │              │               │────────────────>               │
   │              │               │                │               │
   │              │               │ {access_token} │               │
   │              │               │<────────────────               │
   │              │               │                │               │
   │              │               │ GET /userinfo  │               │
   │              │               │────────────────>               │
   │              │               │                │               │
   │              │               │ {email, name}  │               │
   │              │               │<────────────────               │
   │              │               │                │               │
   │              │               │ signIn callback (verify email) │
   │              │               │───────────────────────────────>│
   │              │               │                │               │
   │              │               │ Find/Create User & Account     │
   │              │               │───────────────────────────────>│
   │              │               │                │               │
   │              │               │ User created   │               │
   │              │               │<───────────────────────────────│
   │              │               │                │               │
   │              │ 302 Redirect to /dashboard     │               │
   │              │<───────────────                │               │
   │              │               │                │               │
   │  Dashboard   │               │                │               │
   │<─────────────                │                │               │
   │              │               │                │               │
```

---

## 四、测试矩阵

| 场景 | 输入 | 预期输出 | 覆盖需求 |
|------|------|----------|----------|
| 新用户首次 Google 登录 | 有效 Google 账号 | 创建 User + Account，重定向到 Dashboard | FR-005, US2 |
| 已有用户 Google 登录 | 匹配邮箱的 Google 账号 | 链接 Account，登录到现有账户 | FR-006, US3 |
| 未验证邮箱登录 | email_verified=false | 拒绝登录，显示 EmailNotVerified 错误 | FR-009 |
| 用户取消授权 | 点击 Google 取消 | 返回登录页，无错误显示 | Edge Case 1 |
| Google 返回错误 | invalid_grant 等 | 显示 OAuthCallbackError 消息 | FR-008 |
| 重复 Google 登录 | 同一 Google 账号多次 | 登录到同一账户，无重复 | SC-004, R2 |
| Session 持久化 | 登录后刷新页面 | 保持登录状态 | SC-005, US1-3 |
| 登出 | 点击登出按钮 | Session 终止，重定向登录页 | FR-011, US4 |

---

## 五、监控与告警

### 关键指标

| 指标 | 阈值 | 告警级别 |
|------|------|----------|
| Google 登录成功率 | < 95% | P1 |
| 登录响应时间 p95 | > 5s | P2 |
| 账号创建失败率 | > 1% | P1 |
| OAuth 错误率 | > 5% | P2 |

### 日志事件

```typescript
// 推荐的结构化日志
{
  event: 'google_auth_success' | 'google_auth_failed' | 'account_created' | 'account_linked',
  userId?: string,
  email: string,
  provider: 'google',
  error?: string,
  timestamp: Date,
}
```

---

## 六、回滚计划

如果 Google OAuth 出现问题：

1. **快速回滚**: 在 `authConfig.providers` 中注释掉 Google provider
2. **用户影响**: 仅 Google 登录不可用，密码登录不受影响
3. **数据保留**: User 和 Account 记录保留，恢复后可继续使用
4. **通知**: 登录页显示"Google 登录暂时不可用"

```typescript
// 紧急回滚配置
export const authConfig = {
  providers: [
    // Google({...}),  // 注释掉禁用
    CredentialsProvider({...}),
  ],
  // ...
};
```
