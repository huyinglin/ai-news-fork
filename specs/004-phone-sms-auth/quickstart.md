# Quickstart: 手机号短信验证码登录

**Phase**: 1 | **Date**: 2026-01-04 | **Plan**: [plan.md](./plan.md)

## Summary

本文档定义手机号短信验证码登录功能的集成测试场景，用于验证功能完整性。

---

## 1. 环境准备

### 1.1 依赖安装

```bash
# 安装新依赖
npm install @alicloud/dysmsapi20170525 @alicloud/captcha20230305 \
  @alicloud/openapi-client @alicloud/tea-util ioredis

# 开发依赖
npm install -D @types/ioredis
```

### 1.2 环境变量

```env
# Redis (必需)
REDIS_URL=redis://localhost:6379

# 阿里云短信服务 (必需)
ALIYUN_ACCESS_KEY_ID=your_access_key_id
ALIYUN_ACCESS_KEY_SECRET=your_access_key_secret
ALIYUN_SMS_SIGN_NAME=YourAppName
ALIYUN_SMS_TEMPLATE=SMS_123456789

# 阿里云智能验证 (必需)
NEXT_PUBLIC_ALIYUN_CAPTCHA_PREFIX=xxxxxx
NEXT_PUBLIC_ALIYUN_CAPTCHA_SCENE_ID=your_scene_id

# 手机号加密 (必需)
PHONE_ENCRYPTION_KEY=<64 hex chars>
PHONE_HASH_SALT=github-sentinel-phone
```

### 1.3 数据库迁移

```bash
npx prisma db push
```

### 1.4 启动服务

```bash
# 启动 Redis
docker-compose up -d redis

# 启动开发服务器
npm run dev
```

---

## 2. 集成测试场景

### 2.1 Happy Path - 新用户首次登录

**前置条件**: 手机号 13800138000 未注册

**测试步骤**:

1. 访问登录页面 `/login`
2. 点击"手机号登录"标签
3. 输入手机号: `13800138000`
4. 点击"获取验证码"按钮
5. 完成人机验证 (一点即过)
6. 等待短信验证码
7. 输入收到的6位验证码
8. 点击"登录"按钮

**预期结果**:
- [x] 页面跳转到 `/dashboard`
- [x] 用户已登录状态
- [x] 用户名显示 "用户_8000" (手机号后4位)
- [x] 数据库创建新 User 和 PhoneCredential 记录

### 2.2 Happy Path - 已注册用户登录

**前置条件**: 手机号 13800138000 已注册

**测试步骤**:

1. 访问登录页面 `/login`
2. 选择手机号登录方式
3. 输入已注册手机号: `13800138000`
4. 完成人机验证并获取验证码
5. 输入正确验证码
6. 点击登录

**预期结果**:
- [x] 登录成功，跳转到 `/dashboard`
- [x] 使用已有账户信息
- [x] PhoneCredential.lastUsedAt 更新

### 2.3 Error Case - 手机号格式错误

**测试步骤**:

1. 在手机号输入框输入: `1380013800` (10位)

**预期结果**:
- [x] 实时显示错误提示: "请输入有效的中国大陆手机号"
- [x] "获取验证码"按钮禁用

### 2.4 Error Case - 验证码错误

**前置条件**: 已获取验证码

**测试步骤**:

1. 输入错误验证码: `000000`
2. 点击登录

**预期结果**:
- [x] 显示错误提示: "验证码错误"
- [x] 显示剩余尝试次数: "还可尝试 4 次"
- [x] 验证码输入框清空

### 2.5 Error Case - 验证码过期

**前置条件**: 获取验证码后等待超过5分钟

**测试步骤**:

1. 等待 5 分钟以上
2. 输入验证码
3. 点击登录

**预期结果**:
- [x] 显示错误提示: "验证码已过期，请重新获取"
- [x] 显示"重新获取"按钮

### 2.6 Error Case - 发送频率限制

**测试步骤**:

1. 获取验证码
2. 立即再次点击"获取验证码"

**预期结果**:
- [x] 按钮显示倒计时: "重新获取 (58s)"
- [x] 按钮禁用状态

### 2.7 Error Case - 小时发送次数限制

**前置条件**: 1小时内已发送5次验证码

**测试步骤**:

1. 尝试第6次获取验证码

**预期结果**:
- [x] 显示错误提示: "发送次数过多，请稍后再试"

### 2.8 Error Case - 验证尝试次数锁定

**测试步骤**:

1. 连续输入5次错误验证码

**预期结果**:
- [x] 显示错误提示: "验证失败次数过多，请15分钟后再试"
- [x] 登录按钮禁用
- [x] 手机号输入框禁用

### 2.9 Security Case - 验证码单次使用

**测试步骤**:

1. 获取验证码
2. 使用验证码成功登录
3. 退出登录
4. 使用同一验证码再次登录

**预期结果**:
- [x] 显示错误提示: "验证码已失效，请重新获取"

### 2.10 Security Case - 验证码与手机号绑定

**测试步骤**:

1. 手机号 A 获取验证码 X
2. 使用手机号 B 和验证码 X 登录

**预期结果**:
- [x] 显示错误提示: "验证码错误"

### 2.11 Security Case - 人机验证必需

**测试步骤**:

1. 输入手机号
2. 直接调用 API `/api/trpc/smsAuth.sendCode` (不带 captchaToken)

**预期结果**:
- [x] API 返回错误: `CAPTCHA_REQUIRED`

### 2.12 Security Case - 账户枚举防护

**测试步骤**:

1. 输入未注册手机号获取验证码
2. 输入已注册手机号获取验证码

**预期结果**:
- [x] 两种情况返回相同响应: "验证码已发送"
- [x] 无法通过响应判断手机号是否已注册

---

## 3. E2E 测试用例

### 3.1 phone-login.spec.ts

```typescript
import { test, expect } from '@playwright/test';

test.describe('Phone SMS Login', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    // 切换到手机号登录
    await page.click('[data-testid="phone-login-tab"]');
  });

  test('should validate phone number format', async ({ page }) => {
    const phoneInput = page.locator('[data-testid="phone-input"]');
    const sendButton = page.locator('[data-testid="send-code-button"]');

    // 无效手机号
    await phoneInput.fill('1234567890');
    await expect(page.locator('.error-message')).toContainText('请输入有效的中国大陆手机号');
    await expect(sendButton).toBeDisabled();

    // 有效手机号
    await phoneInput.fill('13800138000');
    await expect(page.locator('.error-message')).not.toBeVisible();
    await expect(sendButton).toBeEnabled();
  });

  test('should show countdown after sending code', async ({ page }) => {
    await page.fill('[data-testid="phone-input"]', '13800138000');

    // Mock CAPTCHA 通过
    await page.click('[data-testid="send-code-button"]');
    // 人机验证通过后...

    // 检查倒计时
    await expect(page.locator('[data-testid="send-code-button"]')).toContainText(/\d+s/);
    await expect(page.locator('[data-testid="send-code-button"]')).toBeDisabled();
  });

  test('should login successfully with valid code', async ({ page }) => {
    await page.fill('[data-testid="phone-input"]', '13800138000');
    await page.click('[data-testid="send-code-button"]');

    // 输入验证码 (测试环境使用固定验证码)
    await page.fill('[data-testid="code-input"]', '123456');
    await page.click('[data-testid="login-button"]');

    // 验证登录成功
    await expect(page).toHaveURL('/dashboard');
  });
});
```

### 3.2 phone-errors.spec.ts

```typescript
import { test, expect } from '@playwright/test';

test.describe('Phone Login Error Cases', () => {
  test('should show error for invalid code', async ({ page }) => {
    await page.goto('/login');
    await page.click('[data-testid="phone-login-tab"]');
    await page.fill('[data-testid="phone-input"]', '13800138000');

    // 获取验证码
    await page.click('[data-testid="send-code-button"]');

    // 输入错误验证码
    await page.fill('[data-testid="code-input"]', '000000');
    await page.click('[data-testid="login-button"]');

    await expect(page.locator('.error-message')).toContainText('验证码错误');
    await expect(page.locator('[data-testid="remaining-attempts"]')).toBeVisible();
  });

  test('should lock after 5 failed attempts', async ({ page }) => {
    await page.goto('/login');
    await page.click('[data-testid="phone-login-tab"]');
    await page.fill('[data-testid="phone-input"]', '13800138000');

    // 获取验证码
    await page.click('[data-testid="send-code-button"]');

    // 5次错误尝试
    for (let i = 0; i < 5; i++) {
      await page.fill('[data-testid="code-input"]', '000000');
      await page.click('[data-testid="login-button"]');
    }

    await expect(page.locator('.error-message')).toContainText('15分钟后再试');
    await expect(page.locator('[data-testid="login-button"]')).toBeDisabled();
  });
});
```

---

## 4. API 测试

### 4.1 使用 curl 测试

```bash
# 发送验证码 (需要有效的 captchaToken)
curl -X POST http://localhost:3000/api/trpc/smsAuth.sendCode \
  -H "Content-Type: application/json" \
  -d '{
    "json": {
      "phone": "13800138000",
      "captchaToken": "valid_captcha_token"
    }
  }'

# 预期响应
# {"result":{"data":{"json":{"success":true,"message":"验证码已发送","cooldownSeconds":60}}}}
```

### 4.2 使用 Vitest 测试

```typescript
// __tests__/sms-auth.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createCaller } from '~/server/api/root';
import { createMockContext } from '~/test/utils';

describe('smsAuth router', () => {
  let caller: ReturnType<typeof createCaller>;

  beforeEach(() => {
    caller = createCaller(createMockContext());
  });

  it('should require captcha token', async () => {
    await expect(
      caller.smsAuth.sendCode({
        phone: '13800138000',
        captchaToken: '',
      })
    ).rejects.toThrow('请完成人机验证');
  });

  it('should validate phone format', async () => {
    await expect(
      caller.smsAuth.sendCode({
        phone: '1234567890',
        captchaToken: 'valid_token',
      })
    ).rejects.toThrow('请输入有效的中国大陆手机号');
  });
});
```

---

## 5. 手动验证清单

### 5.1 功能验证

- [ ] 登录页面显示手机号登录选项卡
- [ ] 手机号输入框实时格式验证
- [ ] 人机验证组件正常加载
- [ ] 验证码发送成功，手机收到短信
- [ ] 60秒倒计时正常显示
- [ ] 验证码输入框支持6位数字
- [ ] 登录成功跳转到仪表板
- [ ] 新用户自动创建账户
- [ ] 已有用户使用现有账户

### 5.2 安全验证

- [ ] 无人机验证时无法发送验证码
- [ ] 60秒内无法重复发送
- [ ] 5次/小时限制生效
- [ ] 验证码5分钟过期
- [ ] 验证码使用后失效
- [ ] 5次错误后锁定15分钟
- [ ] 响应消息不泄露注册状态

### 5.3 数据验证

- [ ] PhoneCredential 记录正确创建
- [ ] 手机号加密存储 (非明文)
- [ ] 手机号哈希索引正确
- [ ] 审计日志脱敏记录

---

## 6. 测试数据

### 6.1 开发环境测试手机号

建议使用阿里云短信服务的测试功能，或配置白名单手机号。

```typescript
// 开发环境可配置固定验证码
if (process.env.NODE_ENV === 'development') {
  const TEST_PHONES = ['13800138000', '13900139000'];
  const TEST_CODE = '123456';
}
```

### 6.2 生成测试密钥

```bash
# 生成加密密钥
openssl rand -hex 32

# 输出示例: a1b2c3d4e5f6...64个字符
```

---

## References

- [Playwright Testing Library](https://playwright.dev/)
- [Vitest](https://vitest.dev/)
- [tRPC Testing](https://trpc.io/docs/client/vanilla/testing)
