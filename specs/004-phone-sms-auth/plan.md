# Implementation Plan: 手机号短信验证码登录

**Branch**: `004-phone-sms-auth` | **Date**: 2026-01-04 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/004-phone-sms-auth/spec.md`

## Summary

实现中国大陆手机号短信验证码登录功能，集成阿里云验证码2.0（短信）和阿里云智能验证（一点即过）服务。支持新用户自动注册和已有用户直接登录，包含完整的安全防护机制（频率限制、验证码绑定、分布式锁、加密存储）。

## Technical Context

**Language/Version**: TypeScript 5.x (Node.js 20+)
**Primary Dependencies**: Next.js 14+ (App Router), NextAuth.js, tRPC, Prisma, @alicloud/dysmsapi20170525 (阿里云短信SDK), ioredis
**Storage**: PostgreSQL (Prisma ORM) + Redis (验证码/频率限制/分布式锁)
**Testing**: Playwright (E2E), Vitest (单元测试)
**Target Platform**: Web (响应式，支持移动端浏览器)
**Project Type**: Web application (T3 Stack)
**Performance Goals**: 每分钟100个验证码请求，验证码验证响应<200ms
**Constraints**: 验证码60秒发送间隔，5分钟有效期，5次错误锁定15分钟
**Scale/Scope**: 现有用户基础扩展，与邮箱/OAuth登录并存

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Durable Execution First | ✅ N/A | 短信发送为单步操作，无需Temporal Workflow |
| II. Polyglot Worker Architecture | ✅ N/A | 纯Node.js实现，无Python依赖 |
| III. Type-Safe Boundaries | ✅ PASS | tRPC + Zod验证，Prisma Schema定义 |
| IV. T3 Stack Conventions | ✅ PASS | Next.js App Router, tRPC, Tailwind |
| V. Separation of Concerns | ✅ PASS | UI组件/tRPC路由/服务层分离 |
| VI. Observability by Design | ✅ PASS | 审计日志，脱敏记录 |
| VII. Test & Validate | ✅ PASS | E2E测试覆盖主要流程 |

**Gate Status**: ✅ PASSED - 无违规项

## Project Structure

### Documentation (this feature)

```text
specs/004-phone-sms-auth/
├── plan.md              # This file
├── research.md          # Phase 0: 阿里云SDK研究、加密方案
├── data-model.md        # Phase 1: Prisma Schema扩展
├── quickstart.md        # Phase 1: 集成测试场景
├── contracts/           # Phase 1: API契约定义
│   ├── sms-auth.ts      # tRPC路由类型定义
│   └── aliyun-sms.ts    # 阿里云SMS接口封装
└── tasks.md             # Phase 2: 任务分解
```

### Source Code (repository root)

```text
src/
├── app/
│   └── (auth)/
│       └── login/
│           └── page.tsx          # 登录页面（扩展手机号登录Tab）
├── components/
│   └── auth/
│       ├── PhoneLoginForm.tsx    # 手机号登录表单组件
│       ├── SmsCodeInput.tsx      # 验证码输入组件
│       └── CaptchaButton.tsx     # 阿里云一点即过按钮
├── server/
│   ├── api/routers/
│   │   └── sms-auth.ts           # tRPC路由：发送验证码/验证登录
│   ├── services/
│   │   ├── aliyun-sms.ts         # 阿里云短信服务封装
│   │   ├── aliyun-captcha.ts     # 阿里云智能验证服务封装
│   │   ├── phone-crypto.ts       # 手机号加密/解密工具
│   │   └── rate-limiter.ts       # Redis频率限制器
│   └── auth/
│       └── phone-provider.ts     # NextAuth手机号Provider
├── lib/
│   └── redis.ts                  # Redis客户端封装
└── env.js                        # 环境变量Schema扩展

prisma/
└── schema.prisma                 # 扩展User模型、新增PhoneCredential

e2e/
├── phone-login.spec.ts           # 手机号登录E2E测试
└── phone-errors.spec.ts          # 错误场景E2E测试
```

**Structure Decision**: 遵循现有T3 Stack目录结构，在auth模块下扩展手机号登录功能。服务层封装阿里云SDK和安全相关逻辑。

## Complexity Tracking

> 无Constitution违规项，此部分留空。
