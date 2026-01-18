# Data Model: 手机号短信验证码登录

**Phase**: 1 | **Date**: 2026-01-04 | **Plan**: [plan.md](./plan.md)

## Summary

本文档定义手机号短信验证码登录功能的数据模型，包括 Prisma Schema 扩展和 Redis 数据结构。

---

## 1. Prisma Schema 扩展

### 1.1 新增 PhoneCredential 模型

```prisma
// ============================================
// PhoneCredential - 手机号凭证
// FR-014: AES-256-GCM 加密存储
// ============================================
model PhoneCredential {
  id             String   @id @default(cuid())
  userId         String   @unique  // 一个用户只能绑定一个手机号
  phoneEncrypted String   // AES-256-GCM 加密的手机号 (格式: iv:tag:encrypted)
  phoneHash      String   @unique  // SHA-256 哈希值 (用于唯一性约束和查询)
  phoneLast4     String   // 手机号后4位明文 (用于客服验证)
  createdAt      DateTime @default(now())
  lastUsedAt     DateTime @default(now())  // 最后使用时间

  // Relations
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([phoneHash])
  @@index([userId])
  @@map("phone_credentials")
}
```

### 1.2 修改 User 模型

```prisma
model User {
  id         String           @id @default(cuid())
  email      String?          @unique  // 改为可选 (手机号用户可能没有邮箱)
  password   String?          // bcrypt hashed - optional for OAuth/phone users
  name       String?
  image      String?
  notifyPref NotifyPreference @default(BOTH)
  createdAt  DateTime         @default(now())
  updatedAt  DateTime         @updatedAt

  // Relations
  subscriptions   Subscription[]
  reports         Report[]
  notifications   Notification[]
  accounts        Account[]
  sessions        Session[]
  phoneCredential PhoneCredential?  // 新增：手机号凭证关联

  @@map("users")
}
```

### 1.3 完整 Schema 变更

```prisma
// ============================================
// 新增枚举 (可选，用于审计日志)
// ============================================
enum LoginMethod {
  EMAIL       // 邮箱密码
  GOOGLE      // Google OAuth
  GITHUB      // GitHub OAuth
  PHONE       // 手机号验证码
}

// ============================================
// PhoneCredential - 手机号凭证
// ============================================
model PhoneCredential {
  id             String   @id @default(cuid())
  userId         String   @unique
  phoneEncrypted String   // iv:tag:encrypted 格式
  phoneHash      String   @unique
  phoneLast4     String
  createdAt      DateTime @default(now())
  lastUsedAt     DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([phoneHash])
  @@index([userId])
  @@map("phone_credentials")
}
```

---

## 2. Redis 数据结构

### 2.1 验证码存储

**Key 格式**: `sms:code:{phoneHash}`
**类型**: Hash
**TTL**: 300 秒 (5分钟)

| 字段 | 类型 | 说明 |
|------|------|------|
| `code` | string | 验证码哈希值 (SHA-256 + salt) |
| `attempts` | string | 验证尝试次数 (0-5) |
| `used` | string | 是否已使用 ("true"/"false") |
| `createdAt` | string | 创建时间戳 (毫秒) |

**示例**:
```
HGETALL sms:code:a1b2c3d4e5f6...
1) "code"
2) "9f86d081884c7d659a2feaa0c55ad015..."
3) "attempts"
4) "0"
5) "used"
6) "false"
7) "createdAt"
8) "1704326400000"
```

### 2.2 发送间隔记录

**Key 格式**: `sms:rate:last:{phoneHash}`
**类型**: String
**TTL**: 60 秒

**值**: 最后发送时间戳 (毫秒)

### 2.3 小时发送计数

**Key 格式**: `sms:rate:hourly:{phoneHash}`
**类型**: String (计数器)
**TTL**: 3600 秒 (1小时)

**值**: 发送次数 (1-5)

### 2.4 手机号锁定

**Key 格式**: `sms:rate:lock:{phoneHash}`
**类型**: String
**TTL**: 900 秒 (15分钟)

**值**: "1" (表示已锁定)

### 2.5 分布式锁

**Key 格式**: `sms:dlock:{operation}:{phoneHash}`
**类型**: String
**TTL**: 10 秒

**值**: `{timestamp}-{random}` (用于安全释放)

**支持的 operation**:
- `send`: 发送验证码操作
- `verify`: 验证验证码操作

---

## 3. 数据流程

### 3.1 发送验证码

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    participant R as Redis
    participant A as Aliyun

    C->>S: sendCode(phone, captchaToken)
    S->>A: verifyCaptcha(captchaToken)
    A-->>S: { valid: true }
    S->>R: acquireLock('send', phoneHash)
    R-->>S: { acquired: true }
    S->>R: checkRateLimit(phoneHash)
    R-->>S: { allowed: true }
    S->>S: generateCode(6位)
    S->>R: storeCode(phoneHash, codeHash)
    S->>A: sendSms(phone, code)
    A-->>S: { success: true }
    S->>R: releaseLock()
    S-->>C: { success: true }
```

### 3.2 验证登录

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    participant R as Redis
    participant D as Database

    C->>S: login(phone, code)
    S->>R: acquireLock('verify', phoneHash)
    R-->>S: { acquired: true }
    S->>R: getCode(phoneHash)
    R-->>S: { codeHash, attempts, used }
    S->>S: verifyCodeHash(code, stored)
    alt 验证成功
        S->>R: markCodeUsed(phoneHash)
        S->>D: findOrCreateUser(phoneHash)
        D-->>S: user
        S->>R: releaseLock()
        S-->>C: { token, user }
    else 验证失败
        S->>R: incrementAttempts(phoneHash)
        S->>R: releaseLock()
        S-->>C: { error: 'InvalidCode' }
    end
```

---

## 4. 索引策略

### 4.1 PostgreSQL 索引

| 表 | 索引 | 用途 |
|----|------|------|
| phone_credentials | `phoneHash` (UNIQUE) | 手机号唯一性 + 快速查询 |
| phone_credentials | `userId` (UNIQUE) | 用户关联查询 |

### 4.2 Redis Key 设计

- **前缀分层**: `sms:code:`, `sms:rate:`, `sms:dlock:`
- **phoneHash 作为后缀**: 保护原始手机号
- **TTL 自动过期**: 无需手动清理

---

## 5. 数据安全

### 5.1 加密存储

| 数据 | 存储方式 | 说明 |
|------|----------|------|
| 手机号 | AES-256-GCM | 可逆加密，用于显示和发送短信 |
| 手机号后4位 | 明文 | 客服验证使用 |
| 验证码 | SHA-256 | 单向哈希，不可逆 |
| 手机号索引 | SHA-256 + Salt | 用于唯一性约束和查询 |

### 5.2 密钥管理

```env
# 加密密钥 (32字节 = 256位)
PHONE_ENCRYPTION_KEY=<64 hex chars>

# 哈希盐值
PHONE_HASH_SALT=github-sentinel-phone
```

---

## 6. 迁移脚本

### 6.1 Prisma Migration

```sql
-- CreateEnum
CREATE TYPE "LoginMethod" AS ENUM ('EMAIL', 'GOOGLE', 'GITHUB', 'PHONE');

-- AlterTable: Make email optional
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;

-- CreateTable
CREATE TABLE "phone_credentials" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "phoneEncrypted" TEXT NOT NULL,
    "phoneHash" TEXT NOT NULL,
    "phoneLast4" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "phone_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "phone_credentials_userId_key" ON "phone_credentials"("userId");
CREATE UNIQUE INDEX "phone_credentials_phoneHash_key" ON "phone_credentials"("phoneHash");
CREATE INDEX "phone_credentials_phoneHash_idx" ON "phone_credentials"("phoneHash");
CREATE INDEX "phone_credentials_userId_idx" ON "phone_credentials"("userId");

-- AddForeignKey
ALTER TABLE "phone_credentials" ADD CONSTRAINT "phone_credentials_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```

### 6.2 回滚脚本

```sql
-- DropForeignKey
ALTER TABLE "phone_credentials" DROP CONSTRAINT "phone_credentials_userId_fkey";

-- DropTable
DROP TABLE "phone_credentials";

-- AlterTable: Restore email NOT NULL (需要先清理数据)
-- ALTER TABLE "users" ALTER COLUMN "email" SET NOT NULL;

-- DropEnum
DROP TYPE "LoginMethod";
```

---

## 7. 验证规则

### 7.1 手机号格式

```typescript
const phoneRegex = /^1[3-9]\d{9}$/;

// 验证规则：
// - 11位数字
// - 以1开头
// - 第二位为3-9
```

### 7.2 验证码格式

```typescript
const codeRegex = /^\d{6}$/;

// 验证规则：
// - 6位数字
```

---

## References

- [Prisma Schema](https://www.prisma.io/docs/concepts/components/prisma-schema)
- [Redis Data Types](https://redis.io/docs/data-types/)
- [AES-GCM Encryption](https://nodejs.org/api/crypto.html#cryptoaes)
