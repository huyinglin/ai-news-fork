# Research: GitHub OAuth Login

**Feature**: 003-wechat-github-auth
**Date**: 2026-01-04
**Status**: Complete

---

## 1. NextAuth.js GitHub Provider 配置

### Decision: 使用 next-auth/providers/github 官方提供者

**Rationale**:
- Auth.js (NextAuth v5) 提供官方 GitHub 提供者，开箱即用
- 与现有 Google OAuth 实现保持一致架构
- 内置 OAuth 2.0 流程处理，包括 state 参数和 PKCE 保护

**Alternatives Considered**:
- 自定义 OAuth 实现：复杂度高，安全风险大，已拒绝
- passport-github：需要额外依赖，不符合 T3 Stack 约定

### 配置示例

```typescript
import GitHub from "next-auth/providers/github"

GitHub({
  clientId: process.env.AUTH_GITHUB_ID,
  clientSecret: process.env.AUTH_GITHUB_SECRET,
  authorization: {
    params: {
      prompt: 'select_account',
      scope: 'read:user user:email',
    },
  },
})
```

---

## 2. GitHub 私有邮箱处理 (R8 风险)

### Decision: 请求 `user:email` scope 并使用 /user/emails API 获取验证邮箱

**Rationale**:
- GitHub 用户可以将邮箱设为私有，默认 OAuth 无法获取
- 请求 `user:email` scope 可获取用户所有邮箱列表
- 选择 `primary: true` 且 `verified: true` 的邮箱

**GitHub Profile 邮箱字段**:
```typescript
interface GitHubProfile {
  email: string | null;  // 可能为 null（私有邮箱场景）
  id: number;            // GitHub User ID (唯一标识)
  login: string;         // GitHub username
  name: string | null;
  avatar_url: string;
}

interface GitHubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
  visibility: "private" | "public";
}
```

**处理策略**:
1. 首先检查 `profile.email`
2. 如果为 null，返回错误提示用户公开邮箱
3. MVP 不实现额外 API 调用获取邮箱列表（简化实现）

---

## 3. 邮箱验证策略 (R1 风险)

### Decision: GitHub 不提供 email_verified 字段，使用 /user/emails API 验证

**Rationale**:
- Google 返回 `email_verified: boolean`，可直接验证
- GitHub 不返回 `email_verified` 字段
- GitHub 需要调用 `/user/emails` 获取 `verified` 状态

**MVP 简化策略**:
- 对于公开邮箱，信任 GitHub 平台验证
- 对于私有邮箱，提示用户公开或设置主邮箱
- 后续版本可添加 `/user/emails` API 调用严格验证

```typescript
async signIn({ account, profile }) {
  if (account?.provider === 'github') {
    const githubProfile = profile as GitHubProfile;

    // 检查邮箱是否可用
    if (!githubProfile.email) {
      console.warn('[AUTH] GitHub login: email is private');
      return '/login?error=EmailRequired';
    }

    // MVP: 信任 GitHub 返回的邮箱
    // 后续版本: 调用 /user/emails 验证 verified 状态
    return true;
  }
  return true;
}
```

---

## 4. 账号关联逻辑

### Decision: 复用 Google OAuth 账号关联模式

**Rationale**:
- 现有 Google OAuth 已实现邮箱匹配账号关联
- Prisma Account 表已有 `@@unique([provider, providerAccountId])` 约束
- 保持代码一致性，减少维护成本

**关联场景**:

| 场景 | 现有账号 | GitHub 邮箱 | 处理方式 |
|------|----------|-------------|----------|
| 新用户 | 无 | 任意 | 创建新 User + Account |
| 已有密码用户 | email@example.com | email@example.com | 关联 Account 到现有 User |
| 已有 Google 用户 | email@example.com | email@example.com | 关联 Account 到现有 User |
| 邮箱不匹配 | user1@example.com | user2@example.com | 创建新 User |

---

## 5. 环境变量配置

### Decision: 使用 Zod 验证必需环境变量

**Rationale**:
- 符合 Constitution III: Type-Safe Boundaries 原则
- 启动时验证，避免运行时错误
- 与现有 Google OAuth 环境变量模式一致

**配置 Schema**:
```typescript
// src/env.js
AUTH_GITHUB_ID: z.string().min(1, 'AUTH_GITHUB_ID is required').optional(),
AUTH_GITHUB_SECRET: z.string().min(1, 'AUTH_GITHUB_SECRET is required').optional(),
```

**GitHub OAuth App 设置**:

| 字段 | 开发环境 | 生产环境 |
|------|----------|----------|
| Homepage URL | `http://localhost:3000` | `https://your-domain.com` |
| Authorization callback URL | `http://localhost:3000/api/auth/callback/github` | `https://your-domain.com/api/auth/callback/github` |

---

## 6. UI 组件设计

### Decision: 创建 GitHubLoginButton 组件，参考 GoogleLoginButton 模式

**Rationale**:
- 保持 UI 一致性和代码风格
- 复用相同的加载状态和错误处理逻辑
- 使用 GitHub 官方品牌颜色和图标

**组件接口**:
```typescript
interface GitHubLoginButtonProps {
  callbackUrl?: string;  // 默认 '/dashboard'
  className?: string;
  disabled?: boolean;
  loading?: boolean;
}
```

---

## 7. 错误消息扩展

### Decision: 扩展 AuthErrorDisplay 支持 GitHub 特有错误

**新增错误码**:

| 错误码 | 中文消息 |
|--------|----------|
| EmailRequired | 需要邮箱地址。请在 GitHub 设置中公开您的邮箱或设置主邮箱。 |
| EmailNotVerified | 您的邮箱未验证。请先验证邮箱后重试。 |

---

## 8. 测试策略

### Decision: E2E 测试覆盖关键登录流程

**测试场景**:
1. 新用户 GitHub 登录 → 创建账号 → 跳转 Dashboard
2. 已有用户 GitHub 登录 → 关联账号 → 登录成功
3. 私有邮箱用户 → 显示 EmailRequired 错误
4. 用户取消授权 → 返回登录页显示提示
5. 重复 GitHub 登录 → 登录同一账户

---

## 总结

| 研究项 | 结论 | 风险缓解 |
|--------|------|----------|
| GitHub Provider | 使用 next-auth/providers/github | 官方支持，维护良好 |
| 私有邮箱 | 请求 user:email scope | MVP 提示用户公开邮箱 |
| 邮箱验证 | 信任 GitHub 平台 | 后续版本严格验证 |
| 账号关联 | 复用 Google OAuth 逻辑 | 已验证可行 |
| 环境变量 | Zod 验证 | 启动时失败快速 |
| UI 组件 | 参考 GoogleLoginButton | 保持一致性 |
