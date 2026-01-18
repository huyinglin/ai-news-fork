# Implementation Plan: GitHub OAuth Login

**Branch**: `003-wechat-github-auth` | **Date**: 2026-01-04 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/003-wechat-github-auth/spec.md`

## Summary

实现 GitHub OAuth 登录功能，允许用户使用 GitHub 账号快速登录 GitHub Sentinel 应用。基于现有的 Google OAuth 实现模式，添加 GitHub 作为第二个 OAuth 提供者，复用 NextAuth.js 基础设施和账号关联逻辑。

## Technical Context

**Language/Version**: TypeScript 5.x (Node.js 20+)
**Primary Dependencies**: NextAuth.js v5, next-auth/providers/github, Zod
**Storage**: PostgreSQL + Prisma (已有 Account 表支持多 OAuth 提供者)
**Testing**: Playwright E2E 测试
**Target Platform**: Next.js 14+ Web 应用
**Project Type**: Web 应用 (T3 Stack)
**Performance Goals**: OAuth 登录流程 < 30秒完成 (SC-001)
**Constraints**: 需要 HTTPS (生产环境), GitHub OAuth App 需预先配置
**Scale/Scope**: 单一功能增强，影响登录页面和用户菜单

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Requirement | Compliance | Notes |
|-----------|-------------|------------|-------|
| III. Type-Safe Boundaries | Zod 验证环境变量 | ✅ 通过 | 需添加 AUTH_GITHUB_ID, AUTH_GITHUB_SECRET 到 env.js |
| IV. T3 Stack Conventions | 使用 NextAuth 而非自定义 REST | ✅ 通过 | 复用现有 NextAuth 配置 |
| V. Separation of Concerns | UI 只显示数据 | ✅ 通过 | GitHubLoginButton 仅触发 signIn |
| VII. Test & Validate | 需要集成测试 | ✅ 通过 | E2E 测试覆盖登录流程 |

**GATE 结果**: ✅ 所有检查通过，无需 Complexity Tracking

## Project Structure

### Documentation (this feature)

```text
specs/003-wechat-github-auth/
├── plan.md              # This file
├── spec.md              # Feature specification
├── risk-analysis.md     # Security risk analysis
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
└── tasks.md             # Phase 2 output
```

### Source Code (repository root)

```text
src/
├── app/
│   └── (auth)/
│       └── login/
│           └── page.tsx           # 添加 GitHubLoginButton
├── components/
│   └── auth/
│       ├── GoogleLoginButton.tsx  # 现有组件（参考模式）
│       ├── GitHubLoginButton.tsx  # 新建组件
│       └── AuthErrorDisplay.tsx   # 扩展错误消息
├── server/
│   └── auth/
│       └── config.ts              # 添加 GitHub provider
└── env.js                         # 添加 GitHub 环境变量验证
```

**Structure Decision**: 复用现有 T3 Stack 结构，在 `src/components/auth/` 下添加 GitHubLoginButton 组件，在 `src/server/auth/config.ts` 中添加 GitHub provider 配置。

## Complexity Tracking

> 无违规项，不需要填写
