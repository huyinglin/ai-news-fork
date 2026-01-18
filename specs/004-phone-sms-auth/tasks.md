# Tasks: 手机号短信验证码登录

**Branch**: `004-phone-sms-auth` | **Date**: 2026-01-04 | **Plan**: [plan.md](./plan.md)

## Overview

本任务文档定义手机号短信验证码登录功能的实现步骤。任务按阶段组织，标记 `[P]` 的任务可并行执行。

---

## Phase 1: Setup (环境准备)

### T001: 安装依赖包 [X]

**File**: `package.json`

安装阿里云 SDK 和 Redis 客户端：

```bash
npm install @alicloud/dysmsapi20170525 @alicloud/captcha20230305 \
  @alicloud/openapi-client @alicloud/tea-util ioredis

npm install -D @types/ioredis
```

**Acceptance**: 依赖安装成功，无版本冲突

---

### T002: 扩展环境变量 Schema [X]

**File**: `src/env.js`

添加阿里云和加密相关环境变量：

```typescript
// 阿里云短信服务
ALIYUN_ACCESS_KEY_ID: z.string().min(1),
ALIYUN_ACCESS_KEY_SECRET: z.string().min(1),
ALIYUN_SMS_SIGN_NAME: z.string().min(1),
ALIYUN_SMS_TEMPLATE: z.string().regex(/^SMS_\d+$/),

// 阿里云智能验证
ALIYUN_CAPTCHA_SCENE_ID: z.string().optional(),

// 手机号加密
PHONE_ENCRYPTION_KEY: z.string().length(64),
PHONE_HASH_SALT: z.string().min(1),
```

**Acceptance**: 环境变量验证通过

---

### T003: 更新 .env.example [X]

**File**: `.env.example`

添加新环境变量示例：

```env
# Phone SMS Auth
ALIYUN_ACCESS_KEY_ID=your_access_key_id
ALIYUN_ACCESS_KEY_SECRET=your_access_key_secret
ALIYUN_SMS_SIGN_NAME=YourAppName
ALIYUN_SMS_TEMPLATE=SMS_123456789
ALIYUN_CAPTCHA_SCENE_ID=

# Phone Encryption
PHONE_ENCRYPTION_KEY=<64_hex_chars>
PHONE_HASH_SALT=github-sentinel-phone

# Client-side CAPTCHA
NEXT_PUBLIC_ALIYUN_CAPTCHA_PREFIX=
NEXT_PUBLIC_ALIYUN_CAPTCHA_SCENE_ID=
```

**Acceptance**: 示例完整

---

### T004: 扩展 Prisma Schema [X]

**File**: `prisma/schema.prisma`

1. 修改 User.email 为可选
2. 添加 PhoneCredential 模型
3. 添加 LoginMethod 枚举（可选）

参见 [data-model.md](./data-model.md)

**Acceptance**: `npx prisma db push` 成功

---

### T005: 创建 Redis 客户端封装 [X]

**File**: `src/lib/redis.ts`

```typescript
import Redis from 'ioredis';

let redis: Redis | null = null;

export function getRedis(): Redis {
  if (!redis) {
    redis = new Redis(process.env.REDIS_URL!, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });
  }
  return redis;
}
```

**Acceptance**: Redis 连接测试通过

---

## Phase 2: Core Services (核心服务)

### T006: 实现手机号加密服务 [P] ✅

**File**: `src/server/services/phone-crypto.ts`

实现：
- `encryptPhone(phone: string): string` - AES-256-GCM 加密
- `decryptPhone(encrypted: string): string` - 解密
- `hashPhone(phone: string): string` - SHA-256 哈希
- `hashCode(code: string, phoneHash: string): string` - 验证码哈希
- `maskPhone(phone: string): string` - 脱敏显示

参见 [research.md](./research.md) Section 4

**Acceptance**: 单元测试通过

---

### T007: 实现阿里云短信服务 [P] ✅

**File**: `src/server/services/aliyun-sms.ts`

实现 `IAliyunSmsService` 接口：
- 创建 SDK 客户端（单例）
- `sendVerificationCode(phone, code)` 方法
- 错误处理和日志记录

参见 [contracts/aliyun-sms.ts](./contracts/aliyun-sms.ts)

**Acceptance**: 短信发送测试通过

---

### T008: 实现阿里云验证码服务 [P] ✅

**File**: `src/server/services/aliyun-captcha.ts`

实现 `IAliyunCaptchaService` 接口：
- 创建 SDK 客户端
- `verify(captchaToken)` 方法
- 验证结果解析

**Acceptance**: 验证测试通过

---

### T009: 实现 Redis 频率限制器 ✅

**File**: `src/server/services/rate-limiter.ts`

实现：
- `checkRateLimit(phoneHash)` - 检查是否可发送
- `recordSend(phoneHash)` - 记录发送
- `incrementAttempts(phoneHash)` - 增加尝试次数
- `lockPhone(phoneHash)` - 锁定手机号
- `acquireLock(phoneHash, operation)` - 获取分布式锁

参见 [research.md](./research.md) Section 3

**Acceptance**: 频率限制测试通过

---

### T010: 实现验证码存储服务 ✅

**File**: `src/server/services/verification-code.ts`

实现：
- `generateCode()` - 生成6位数字验证码
- `storeCode(phoneHash, codeHash)` - 存储到 Redis
- `getCode(phoneHash)` - 获取验证码记录
- `markCodeUsed(phoneHash)` - 标记已使用
- `deleteCode(phoneHash)` - 删除验证码

**Acceptance**: 验证码流程测试通过

---

## Phase 3: API Layer (API 层)

### T011: 创建 sms-auth tRPC Router ✅

**File**: `src/server/api/routers/sms-auth.ts`

实现路由：
- `sendCode` - 发送验证码 (FR-003, FR-011)
- `verifyCode` - 验证验证码 (FR-012, FR-013)
- `getSendStatus` - 获取发送状态

参见 [contracts/sms-auth.ts](./contracts/sms-auth.ts)

**Acceptance**: tRPC 测试通过

---

### T012: 注册 Router 到 App Router ✅

**File**: `src/server/api/root.ts`

```typescript
import { smsAuthRouter } from './routers/sms-auth';

export const appRouter = createTRPCRouter({
  // ... existing routers
  smsAuth: smsAuthRouter,
});
```

**Acceptance**: API 可访问

---

### T013: 实现 NextAuth Phone Provider ✅

**File**: `src/server/auth/phone-provider.ts`

创建自定义 Credentials Provider：
- `id: 'phone'`
- `authorize` 函数实现验证码验证
- 新用户自动注册 (FR-007)
- 已有用户直接登录 (FR-008)

参见 [research.md](./research.md) Section 5

**Acceptance**: 登录测试通过

---

### T014: 集成 Phone Provider 到 Auth Config ✅

**File**: `src/server/auth/config.ts`

在 `providers` 数组中添加 Phone Provider

**Acceptance**: NextAuth 配置有效

---

## Phase 4: UI Components (UI 组件)

### T015: 创建 PhoneLoginForm 组件 [P] ✅

**File**: `src/components/auth/PhoneLoginForm.tsx`

实现：
- 手机号输入框 + 实时格式验证 (FR-002)
- 验证码输入框
- 登录按钮
- 错误显示
- 表单状态管理

**Acceptance**: 组件渲染正确

---

### T016: 创建 SmsCodeInput 组件 [P] ✅

**File**: `src/components/auth/SmsCodeInput.tsx`

实现：
- 6位数字输入
- 自动聚焦
- 输入完成回调

**Acceptance**: 组件交互正确

---

### T017: 创建 CaptchaButton 组件 [P] ✅

**File**: `src/components/auth/CaptchaButton.tsx`

实现：
- 加载阿里云验证码脚本
- 初始化一点即过验证
- 验证成功回调
- 倒计时显示

参见 [research.md](./research.md) Section 2

**Acceptance**: 人机验证流程正确

---

### T018: 更新登录页面 ✅

**File**: `src/app/(auth)/login/page.tsx`

修改：
- 添加手机号登录 Tab
- 集成 PhoneLoginForm
- 更新错误处理

**Acceptance**: 登录页面显示正确

---

## Phase 5: Testing (测试)

### T019: 创建服务单元测试 [P] ✅

**Files**:
- `src/server/services/__tests__/phone-crypto.test.ts`
- `src/server/services/__tests__/rate-limiter.test.ts`
- `src/server/services/__tests__/verification-code.test.ts`

**Acceptance**: 所有测试通过

---

### T020: 创建 E2E 测试 - Happy Path [P] ✅

**File**: `e2e/phone-login.spec.ts`

测试场景：
- 新用户首次登录
- 已注册用户登录
- 手机号格式验证

参见 [quickstart.md](./quickstart.md)

**Acceptance**: E2E 测试通过

---

### T021: 创建 E2E 测试 - Error Cases [P] ✅

**File**: `e2e/phone-errors.spec.ts`

测试场景：
- 验证码错误
- 验证码过期
- 频率限制
- 锁定

**Acceptance**: E2E 测试通过

---

## Phase 6: Polish (完善)

### T022: 实现审计日志 ✅

**File**: `src/server/services/audit-log.ts`

记录：
- 发送验证码事件
- 验证成功/失败事件
- 脱敏处理 (FR-017)

**Acceptance**: 日志记录正确

---

### T023: 更新 AuthErrorDisplay ✅

**File**: `src/components/auth/AuthErrorDisplay.tsx`

添加手机号登录相关错误消息：
- `PhoneLocked`
- `CodeExpired`
- `TooManyAttempts`

**Acceptance**: 错误显示正确

---

### T024: 运行完整测试套件 ✅

```bash
npm run lint
npm run typecheck
npm run test
npm run e2e
npm run build
```

**Acceptance**: 所有检查通过

---

## Task Dependencies

```mermaid
graph TD
    T001[T001: 安装依赖] --> T002[T002: 环境变量]
    T001 --> T003[T003: .env.example]
    T002 --> T004[T004: Prisma Schema]
    T002 --> T005[T005: Redis 客户端]

    T005 --> T006[T006: 加密服务]
    T002 --> T007[T007: 短信服务]
    T002 --> T008[T008: 验证码服务]
    T005 --> T009[T009: 频率限制]
    T005 --> T010[T010: 验证码存储]

    T006 --> T011[T011: tRPC Router]
    T007 --> T011
    T008 --> T011
    T009 --> T011
    T010 --> T011

    T011 --> T012[T012: Router 注册]
    T011 --> T013[T013: Phone Provider]
    T013 --> T014[T014: Auth Config]

    T014 --> T015[T015: PhoneLoginForm]
    T014 --> T016[T016: SmsCodeInput]
    T014 --> T017[T017: CaptchaButton]

    T015 --> T018[T018: 登录页面]
    T016 --> T018
    T017 --> T018

    T011 --> T019[T019: 单元测试]
    T018 --> T020[T020: E2E Happy Path]
    T018 --> T021[T021: E2E Errors]

    T020 --> T022[T022: 审计日志]
    T021 --> T023[T023: 错误显示]
    T022 --> T024[T024: 完整测试]
    T023 --> T024
```

---

## Parallel Execution Groups

以下任务可并行执行：

| Group | Tasks | 依赖 |
|-------|-------|------|
| P1 | T006, T007, T008 | T002, T005 |
| P2 | T009, T010 | T005 |
| P3 | T015, T016, T017 | T014 |
| P4 | T019, T020, T021 | T011, T018 |

---

## Completion Checklist

- [x] Phase 1: Setup (T001-T005)
- [x] Phase 2: Core Services (T006-T010)
- [x] Phase 3: API Layer (T011-T014)
- [x] Phase 4: UI Components (T015-T018)
- [x] Phase 5: Testing (T019-T021)
- [x] Phase 6: Polish (T022-T024)

---

## Notes

- User Story 4 (手机号与现有账户关联) 标记为 P2，可延后实现
- 开发环境可配置固定验证码用于测试
- 生产环境需确保 Redis 高可用
