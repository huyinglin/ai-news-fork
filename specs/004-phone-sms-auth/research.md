# Research: 手机号短信验证码登录

**Phase**: 0 | **Date**: 2026-01-04 | **Plan**: [plan.md](./plan.md)

## Summary

本文档记录手机号短信验证码登录功能的技术研究，包括阿里云短信/验证码服务集成、Redis使用模式、加密方案选型和NextAuth.js集成方案。

---

## 1. 阿里云短信服务 (SMS) 集成

### 1.1 SDK 选型

**推荐SDK**: `@alicloud/dysmsapi20170525` (V2.0 SDK)

```bash
npm install @alicloud/dysmsapi20170525 @alicloud/openapi-client @alicloud/tea-util
```

**选型理由**:
- V2.0 SDK 解决了 V1.0 单 Client 线程安全问题
- 更强的健壮性和易用性
- V1.0 SDK 已不再维护

### 1.2 核心代码模式

```typescript
import Dysmsapi20170525, { SendSmsRequest } from '@alicloud/dysmsapi20170525';
import * as OpenApi from '@alicloud/openapi-client';
import * as Util from '@alicloud/tea-util';

// 客户端创建（单例模式）
function createSmsClient(): Dysmsapi20170525 {
  const config = new OpenApi.Config({
    accessKeyId: process.env.ALIYUN_ACCESS_KEY_ID,
    accessKeySecret: process.env.ALIYUN_ACCESS_KEY_SECRET,
  });
  config.endpoint = 'dysmsapi.aliyuncs.com';
  return new Dysmsapi20170525(config);
}

// 发送验证码
async function sendVerificationCode(
  phone: string,
  code: string
): Promise<{ success: boolean; bizId?: string; error?: string }> {
  const client = createSmsClient();

  const request = new SendSmsRequest({
    phoneNumbers: phone,
    signName: process.env.ALIYUN_SMS_SIGN_NAME,    // 短信签名
    templateCode: process.env.ALIYUN_SMS_TEMPLATE, // 模板CODE
    templateParam: JSON.stringify({ code }),        // 模板变量
  });

  const runtime = new Util.RuntimeOptions({});

  try {
    const response = await client.sendSmsWithOptions(request, runtime);
    if (response.body.code === 'OK') {
      return { success: true, bizId: response.body.bizId };
    }
    return { success: false, error: response.body.message };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}
```

### 1.3 环境变量

```env
# 阿里云短信服务
ALIYUN_ACCESS_KEY_ID=your_access_key_id
ALIYUN_ACCESS_KEY_SECRET=your_access_key_secret
ALIYUN_SMS_SIGN_NAME=YourAppName      # 短信签名
ALIYUN_SMS_TEMPLATE=SMS_123456789     # 验证码模板CODE
```

### 1.4 参考文档

- [阿里云短信服务官方帮助中心](https://help.aliyun.com/zh/sms/)
- [SDK版本下载安装使用指南](https://help.aliyun.com/zh/sms/developer-reference/sdk-product-overview/)
- [OpenAPI集成示例](https://help.aliyun.com/zh/sms/developer-reference/using-the-openapi-example)

---

## 2. 阿里云智能验证 (CAPTCHA 2.0) 集成

### 2.1 前端集成

**一点即过模式** - 用户只需点击按钮即可完成验证。

```html
<!-- 页面头部加载配置 -->
<script>
  window.AliyunCaptchaConfig = {
    region: "cn",
    prefix: "xxxxxx",  // 身份标识（阿里云控制台获取）
  };
</script>
<script src="https://o.alicdn.com/captcha-frontend/aliyunCaptcha/AliyunCaptcha.js"></script>
```

**React 组件封装**:

```tsx
// CaptchaButton.tsx
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

interface CaptchaButtonProps {
  onVerify: (token: string) => void;
  disabled?: boolean;
}

declare global {
  interface Window {
    AliyunCaptcha: {
      init: (config: {
        SceneId: string;
        prefix: string;
        mode: string;
        element: string;
        button: string;
        captchaVerifyCallback: (token: string) => Promise<{ captchaResult: boolean }>;
        onBizResultCallback: (result: boolean) => void;
      }) => { destroy: () => void };
    };
  }
}

export function CaptchaButton({ onVerify, disabled }: CaptchaButtonProps) {
  const captchaRef = useRef<{ destroy: () => void } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // 等待脚本加载
    const checkReady = setInterval(() => {
      if (window.AliyunCaptcha) {
        setReady(true);
        clearInterval(checkReady);
      }
    }, 100);

    return () => clearInterval(checkReady);
  }, []);

  useEffect(() => {
    if (!ready || disabled) return;

    captchaRef.current = window.AliyunCaptcha.init({
      SceneId: process.env.NEXT_PUBLIC_ALIYUN_CAPTCHA_SCENE_ID!,
      prefix: process.env.NEXT_PUBLIC_ALIYUN_CAPTCHA_PREFIX!,
      mode: 'popup', // 弹出式
      element: '#captcha-element',
      button: '#captcha-button',
      captchaVerifyCallback: async (token: string) => {
        onVerify(token);
        return { captchaResult: true };
      },
      onBizResultCallback: () => {},
    });

    return () => captchaRef.current?.destroy();
  }, [ready, disabled, onVerify]);

  return (
    <>
      <div id="captcha-element" />
      <button
        id="captcha-button"
        type="button"
        disabled={disabled || !ready}
        className="..."
      >
        获取验证码
      </button>
    </>
  );
}
```

### 2.2 服务端验证

**API 端点** (按区域):
- 中国（上海）: `captcha.cn-shanghai.aliyuncs.com`
- 国际（新加坡）: `captcha.ap-southeast-1.aliyuncs.com`

**Node.js SDK**:

```bash
npm install @alicloud/captcha20230305
```

```typescript
import Captcha20230305, { VerifyIntelligentCaptchaRequest } from '@alicloud/captcha20230305';
import * as OpenApi from '@alicloud/openapi-client';

function createCaptchaClient(): Captcha20230305 {
  const config = new OpenApi.Config({
    accessKeyId: process.env.ALIYUN_ACCESS_KEY_ID,
    accessKeySecret: process.env.ALIYUN_ACCESS_KEY_SECRET,
    endpoint: 'captcha.cn-shanghai.aliyuncs.com',
  });
  return new Captcha20230305(config);
}

async function verifyCaptcha(
  captchaToken: string,
  sceneId?: string
): Promise<{ valid: boolean; certifyId?: string }> {
  const client = createCaptchaClient();

  const request = new VerifyIntelligentCaptchaRequest({
    captchaVerifyParam: captchaToken,
    sceneId: sceneId,
  });

  const response = await client.verifyIntelligentCaptcha(request);

  return {
    valid: response.body.result?.verifyResult === true,
    certifyId: response.body.result?.certifyId,
  };
}
```

### 2.3 响应格式

```json
{
  "Code": "Success",
  "RequestId": "xxx",
  "Result": {
    "VerifyResult": true,
    "VerifyCode": "T001",
    "CertifyId": "xxx"
  }
}
```

**VerifyCode 状态码**:
- `T001`: 验证通过
- `F-*`: 各类失败（详见阿里云文档）

### 2.4 参考文档

- [阿里云验证码2.0 Web/H5客户端接入](https://help.aliyun.com/zh/captcha/captcha2-0/user-guide/new-architecture-for-web-and-h5-client-access)
- [服务端接入指南](https://help.aliyun.com/zh/captcha/captcha2-0/user-guide/server-integration)

---

## 3. Redis 使用模式

### 3.1 客户端封装

```typescript
// lib/redis.ts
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

### 3.2 验证码存储 (TTL 5分钟)

```typescript
// 存储验证码（哈希值）
const KEY_PREFIX = 'sms:code:';
const CODE_TTL = 300; // 5分钟

async function storeVerificationCode(
  phoneHash: string,
  codeHash: string
): Promise<void> {
  const redis = getRedis();
  const key = `${KEY_PREFIX}${phoneHash}`;

  // 使用 Hash 存储多字段
  await redis.multi()
    .hset(key, {
      code: codeHash,
      attempts: '0',
      used: 'false',
      createdAt: Date.now().toString(),
    })
    .expire(key, CODE_TTL)
    .exec();
}

// 获取并验证
async function getVerificationCode(phoneHash: string): Promise<{
  codeHash: string;
  attempts: number;
  used: boolean;
} | null> {
  const redis = getRedis();
  const key = `${KEY_PREFIX}${phoneHash}`;

  const data = await redis.hgetall(key);
  if (!data.code) return null;

  return {
    codeHash: data.code,
    attempts: parseInt(data.attempts || '0', 10),
    used: data.used === 'true',
  };
}

// 增加尝试次数
async function incrementAttempts(phoneHash: string): Promise<number> {
  const redis = getRedis();
  const key = `${KEY_PREFIX}${phoneHash}`;
  return redis.hincrby(key, 'attempts', 1);
}

// 标记已使用
async function markCodeUsed(phoneHash: string): Promise<void> {
  const redis = getRedis();
  const key = `${KEY_PREFIX}${phoneHash}`;
  await redis.hset(key, 'used', 'true');
}
```

### 3.3 频率限制 (滑动窗口)

```typescript
const RATE_LIMIT_PREFIX = 'sms:rate:';
const SEND_INTERVAL = 60;     // 60秒发送间隔
const HOURLY_LIMIT = 5;       // 1小时内最多5次
const LOCKOUT_DURATION = 900; // 锁定15分钟

async function checkRateLimit(phoneHash: string): Promise<{
  allowed: boolean;
  waitSeconds?: number;
  reason?: string;
}> {
  const redis = getRedis();
  const now = Date.now();

  // 检查锁定状态
  const lockKey = `${RATE_LIMIT_PREFIX}lock:${phoneHash}`;
  const lockTTL = await redis.ttl(lockKey);
  if (lockTTL > 0) {
    return { allowed: false, waitSeconds: lockTTL, reason: 'locked' };
  }

  // 检查60秒间隔
  const lastSendKey = `${RATE_LIMIT_PREFIX}last:${phoneHash}`;
  const lastSend = await redis.get(lastSendKey);
  if (lastSend) {
    const elapsed = Math.floor((now - parseInt(lastSend, 10)) / 1000);
    if (elapsed < SEND_INTERVAL) {
      return { allowed: false, waitSeconds: SEND_INTERVAL - elapsed, reason: 'interval' };
    }
  }

  // 检查1小时内发送次数
  const hourlyKey = `${RATE_LIMIT_PREFIX}hourly:${phoneHash}`;
  const hourlyCount = await redis.incr(hourlyKey);
  if (hourlyCount === 1) {
    await redis.expire(hourlyKey, 3600);
  }
  if (hourlyCount > HOURLY_LIMIT) {
    return { allowed: false, reason: 'hourly_limit' };
  }

  // 记录发送时间
  await redis.set(lastSendKey, now.toString(), 'EX', SEND_INTERVAL);

  return { allowed: true };
}

// 锁定手机号
async function lockPhone(phoneHash: string): Promise<void> {
  const redis = getRedis();
  const lockKey = `${RATE_LIMIT_PREFIX}lock:${phoneHash}`;
  await redis.set(lockKey, '1', 'EX', LOCKOUT_DURATION);
}
```

### 3.4 分布式锁 (防并发)

```typescript
const LOCK_PREFIX = 'sms:dlock:';
const LOCK_TTL = 10; // 10秒锁超时

async function acquireLock(phoneHash: string, operation: string): Promise<{
  acquired: boolean;
  release: () => Promise<void>;
}> {
  const redis = getRedis();
  const lockKey = `${LOCK_PREFIX}${operation}:${phoneHash}`;
  const lockValue = `${Date.now()}-${Math.random()}`;

  // SETNX with TTL
  const acquired = await redis.set(lockKey, lockValue, 'EX', LOCK_TTL, 'NX');

  return {
    acquired: acquired === 'OK',
    release: async () => {
      // 使用 Lua 脚本确保只释放自己的锁
      const script = `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("del", KEYS[1])
        else
          return 0
        end
      `;
      await redis.eval(script, 1, lockKey, lockValue);
    },
  };
}
```

---

## 4. 手机号加密方案

### 4.1 AES-256-GCM 加密

```typescript
// services/phone-crypto.ts
import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

// 密钥从环境变量加载（32字节 = 256位）
function getEncryptionKey(): Buffer {
  const key = process.env.PHONE_ENCRYPTION_KEY;
  if (!key || key.length !== 64) {
    throw new Error('PHONE_ENCRYPTION_KEY must be 64 hex characters (32 bytes)');
  }
  return Buffer.from(key, 'hex');
}

export function encryptPhone(phone: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);

  const cipher = createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(phone, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const tag = cipher.getAuthTag();

  // 格式: iv:tag:encrypted
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted}`;
}

export function decryptPhone(encryptedData: string): string {
  const key = getEncryptionKey();
  const [ivHex, tagHex, encrypted] = encryptedData.split(':');

  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}
```

### 4.2 手机号哈希 (用于查询)

```typescript
const SALT_PREFIX = process.env.PHONE_HASH_SALT || 'github-sentinel-phone';

export function hashPhone(phone: string): string {
  return createHash('sha256')
    .update(`${SALT_PREFIX}:${phone}`)
    .digest('hex');
}
```

### 4.3 脱敏显示

```typescript
export function maskPhone(phone: string): string {
  // 138****1234
  if (phone.length !== 11) return phone;
  return `${phone.slice(0, 3)}****${phone.slice(7)}`;
}
```

### 4.4 环境变量

```env
# 手机号加密密钥 (32字节 = 64个十六进制字符)
PHONE_ENCRYPTION_KEY=your_64_hex_character_key_here

# 手机号哈希盐值
PHONE_HASH_SALT=github-sentinel-phone
```

**密钥生成命令**:
```bash
openssl rand -hex 32
```

---

## 5. NextAuth.js 集成方案

### 5.1 自定义 Credentials Provider

基于现有 `src/server/auth/config.ts`，添加手机号 Provider：

```typescript
// 手机号凭证 Schema
const phoneCredentialsSchema = z.object({
  phone: z.string().regex(/^1[3-9]\d{9}$/, '无效的手机号格式'),
  code: z.string().length(6, '验证码必须是6位数字'),
});

// 在 providers 数组中添加
CredentialsProvider({
  id: 'phone',
  name: 'phone',
  credentials: {
    phone: { label: 'Phone', type: 'tel' },
    code: { label: 'Code', type: 'text' },
  },
  async authorize(credentials) {
    const parsed = phoneCredentialsSchema.safeParse(credentials);
    if (!parsed.success) {
      throw new Error('InvalidFormat');
    }

    const { phone, code } = parsed.data;
    const phoneHash = hashPhone(phone);

    // 获取分布式锁
    const lock = await acquireLock(phoneHash, 'verify');
    if (!lock.acquired) {
      throw new Error('TooManyRequests');
    }

    try {
      // 验证码校验
      const storedCode = await getVerificationCode(phoneHash);
      if (!storedCode) {
        throw new Error('CodeExpired');
      }
      if (storedCode.used) {
        throw new Error('CodeUsed');
      }
      if (storedCode.attempts >= 5) {
        await lockPhone(phoneHash);
        throw new Error('TooManyAttempts');
      }

      const inputCodeHash = hashCode(code, phoneHash);
      if (storedCode.codeHash !== inputCodeHash) {
        await incrementAttempts(phoneHash);
        throw new Error('InvalidCode');
      }

      // 验证成功，标记已使用
      await markCodeUsed(phoneHash);

      // 查找或创建用户
      let user = await findUserByPhone(phoneHash);
      if (!user) {
        user = await createUserWithPhone(phone, phoneHash);
      }

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: maskPhone(phone),
      };
    } finally {
      await lock.release();
    }
  },
}),
```

### 5.2 与现有 OAuth 并存

当前项目已支持：
- Google OAuth
- GitHub OAuth
- 邮箱密码登录

手机号登录将作为第四种登录方式，使用 `id: 'phone'` 区分。

### 5.3 用户查找逻辑

```typescript
async function findUserByPhone(phoneHash: string): Promise<User | null> {
  return db.phoneCredential.findUnique({
    where: { phoneHash },
    include: { user: true },
  }).then(cred => cred?.user ?? null);
}

async function createUserWithPhone(phone: string, phoneHash: string): Promise<User> {
  const encryptedPhone = encryptPhone(phone);
  const phoneLast4 = phone.slice(-4);
  const defaultName = `用户_${phoneLast4}`;

  return db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: defaultName,
        email: null, // 手机号用户可能没有邮箱
      },
    });

    await tx.phoneCredential.create({
      data: {
        userId: user.id,
        phoneEncrypted: encryptedPhone,
        phoneHash,
        phoneLast4,
      },
    });

    return user;
  });
}
```

---

## 6. 项目集成点

### 6.1 现有结构分析

| 文件 | 当前状态 | 需要修改 |
|------|----------|----------|
| `src/env.js` | 已有 REDIS_URL | 添加阿里云相关变量 |
| `src/server/auth/config.ts` | Google/GitHub/邮箱 | 添加 Phone Provider |
| `prisma/schema.prisma` | User 模型 | 添加 PhoneCredential 模型 |
| `src/app/(auth)/login/page.tsx` | OAuth + 邮箱表单 | 添加手机号登录 Tab |

### 6.2 新增文件

```text
src/
├── components/auth/
│   ├── PhoneLoginForm.tsx     # 手机号登录表单
│   ├── SmsCodeInput.tsx       # 验证码输入
│   └── CaptchaButton.tsx      # 阿里云验证码按钮
├── server/
│   ├── api/routers/sms-auth.ts # tRPC 路由
│   ├── services/
│   │   ├── aliyun-sms.ts      # 短信服务
│   │   ├── aliyun-captcha.ts  # 验证码服务
│   │   ├── phone-crypto.ts    # 加密工具
│   │   └── rate-limiter.ts    # 频率限制
│   └── auth/phone-provider.ts  # NextAuth Provider
└── lib/redis.ts                # Redis 客户端
```

### 6.3 数据库迁移

需要 Prisma Migration 添加：
- `PhoneCredential` 模型
- User 模型扩展（可选邮箱）

---

## 7. 风险与缓解措施

| 风险 | 缓解措施 |
|------|----------|
| 短信轰炸 | 所有请求强制人机验证 + 频率限制 |
| 验证码泄露 | 单向哈希存储 + 单次使用 |
| 手机号泄露 | AES-256-GCM 加密 + 密钥分离 |
| 暴力破解 | 5次错误锁定15分钟 |
| 并发攻击 | Redis 分布式锁 |
| 账户枚举 | 统一响应消息 |

---

## 8. 依赖清单

```json
{
  "dependencies": {
    "@alicloud/dysmsapi20170525": "^3.0.0",
    "@alicloud/captcha20230305": "latest",
    "@alicloud/openapi-client": "latest",
    "@alicloud/tea-util": "latest",
    "ioredis": "^5.4.1"
  }
}
```

---

## References

- [阿里云短信服务](https://help.aliyun.com/zh/sms/)
- [阿里云验证码2.0](https://help.aliyun.com/zh/captcha/captcha2-0/)
- [ioredis GitHub](https://github.com/redis/ioredis)
- [NextAuth.js Credentials](https://authjs.dev/getting-started/authentication/credentials)
