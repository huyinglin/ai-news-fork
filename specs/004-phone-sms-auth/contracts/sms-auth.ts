/**
 * SMS Authentication tRPC Router Contract
 *
 * Phase: 1 | Date: 2026-01-04 | Plan: ../plan.md
 *
 * 定义手机号短信验证码登录的 tRPC 路由类型和输入/输出 Schema
 */

import { z } from 'zod';

// ============================================
// Input Schemas
// ============================================

/**
 * 中国大陆手机号格式校验
 * FR-002: 11位数字，以1开头，第二位为3-9
 */
export const phoneSchema = z
  .string()
  .regex(/^1[3-9]\d{9}$/, '请输入有效的中国大陆手机号');

/**
 * 验证码格式校验
 */
export const codeSchema = z
  .string()
  .length(6, '验证码必须是6位数字')
  .regex(/^\d{6}$/, '验证码必须是6位数字');

/**
 * 发送验证码请求
 * FR-011: 必须包含人机验证 token
 */
export const sendCodeInputSchema = z.object({
  phone: phoneSchema,
  captchaToken: z.string().min(1, '请完成人机验证'),
});

export type SendCodeInput = z.infer<typeof sendCodeInputSchema>;

/**
 * 验证验证码请求（用于登录）
 */
export const verifyCodeInputSchema = z.object({
  phone: phoneSchema,
  code: codeSchema,
});

export type VerifyCodeInput = z.infer<typeof verifyCodeInputSchema>;

// ============================================
// Output Schemas
// ============================================

/**
 * 发送验证码响应
 * FR-016: 统一响应信息，不区分手机号是否已注册
 */
export const sendCodeOutputSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  // 倒计时秒数 (60秒)
  cooldownSeconds: z.number().optional(),
});

export type SendCodeOutput = z.infer<typeof sendCodeOutputSchema>;

/**
 * 验证验证码响应
 */
export const verifyCodeOutputSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  // 剩余尝试次数 (验证失败时返回)
  remainingAttempts: z.number().optional(),
  // 锁定剩余时间 (锁定时返回)
  lockoutSeconds: z.number().optional(),
});

export type VerifyCodeOutput = z.infer<typeof verifyCodeOutputSchema>;

// ============================================
// Error Codes
// ============================================

/**
 * 错误码定义
 */
export const SmsAuthErrorCodes = {
  // 人机验证
  CAPTCHA_REQUIRED: 'CAPTCHA_REQUIRED',
  CAPTCHA_INVALID: 'CAPTCHA_INVALID',

  // 手机号格式
  PHONE_INVALID: 'PHONE_INVALID',

  // 频率限制
  RATE_LIMIT_INTERVAL: 'RATE_LIMIT_INTERVAL', // 60秒间隔限制
  RATE_LIMIT_HOURLY: 'RATE_LIMIT_HOURLY', // 1小时5次限制
  PHONE_LOCKED: 'PHONE_LOCKED', // 手机号被锁定

  // 验证码
  CODE_INVALID: 'CODE_INVALID', // 验证码错误
  CODE_EXPIRED: 'CODE_EXPIRED', // 验证码过期
  CODE_USED: 'CODE_USED', // 验证码已使用

  // 系统错误
  SMS_SEND_FAILED: 'SMS_SEND_FAILED', // 短信发送失败
  SYSTEM_ERROR: 'SYSTEM_ERROR', // 系统错误
} as const;

export type SmsAuthErrorCode =
  (typeof SmsAuthErrorCodes)[keyof typeof SmsAuthErrorCodes];

// ============================================
// tRPC Router Type Definition
// ============================================

/**
 * SMS Auth Router 类型定义
 *
 * 路由: src/server/api/routers/sms-auth.ts
 */
export interface SmsAuthRouter {
  /**
   * 发送验证码
   *
   * 流程:
   * 1. 验证人机验证 token (FR-011)
   * 2. 检查频率限制 (FR-004)
   * 3. 生成6位数字验证码
   * 4. 存储验证码哈希到 Redis (FR-005)
   * 5. 调用阿里云短信服务发送 (FR-003)
   * 6. 返回统一响应 (FR-016)
   */
  sendCode: {
    input: SendCodeInput;
    output: SendCodeOutput;
  };

  /**
   * 验证验证码
   *
   * 流程:
   * 1. 获取分布式锁 (FR-015)
   * 2. 从 Redis 获取验证码记录
   * 3. 校验验证码与手机号绑定 (FR-012)
   * 4. 验证哈希值匹配
   * 5. 成功则标记已使用 (FR-013)
   * 6. 失败则增加尝试次数 (FR-006)
   */
  verifyCode: {
    input: VerifyCodeInput;
    output: VerifyCodeOutput;
  };

  /**
   * 检查发送状态
   *
   * 用于前端获取倒计时状态 (页面刷新后恢复)
   */
  getSendStatus: {
    input: { phone: z.infer<typeof phoneSchema> };
    output: {
      canSend: boolean;
      cooldownSeconds: number;
    };
  };
}

// ============================================
// Audit Log Types
// ============================================

/**
 * 审计日志类型
 * FR-010, FR-017: 脱敏记录
 */
export interface SmsAuthAuditLog {
  action: 'SEND_CODE' | 'VERIFY_CODE' | 'LOGIN_SUCCESS' | 'LOGIN_FAILED';
  phoneMasked: string; // 138****1234
  ip: string;
  userAgent?: string;
  result: 'SUCCESS' | 'FAILED';
  errorCode?: SmsAuthErrorCode;
  timestamp: Date;
  // 不记录完整手机号和验证码
}

// ============================================
// Constants
// ============================================

export const SMS_AUTH_CONSTANTS = {
  /** 验证码长度 */
  CODE_LENGTH: 6,

  /** 验证码有效期 (秒) */
  CODE_TTL: 300, // 5分钟

  /** 发送间隔 (秒) */
  SEND_INTERVAL: 60,

  /** 每小时最大发送次数 */
  HOURLY_LIMIT: 5,

  /** 最大验证尝试次数 */
  MAX_ATTEMPTS: 5,

  /** 锁定时间 (秒) */
  LOCKOUT_DURATION: 900, // 15分钟

  /** 分布式锁超时 (秒) */
  LOCK_TTL: 10,
} as const;
