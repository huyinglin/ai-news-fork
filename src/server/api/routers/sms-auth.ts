/**
 * SMS Authentication tRPC Router
 * Handles phone number verification code sending and validation
 */

import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { createTRPCRouter, publicProcedure } from '~/server/api/trpc';

// ============================================
// Input Schemas (from contracts/sms-auth.ts)
// ============================================

/**
 * Chinese mainland phone number format validation
 * FR-002: 11 digits, starts with 1, second digit is 3-9
 */
const phoneSchema = z.string().regex(/^1[3-9]\d{9}$/, '请输入有效的中国大陆手机号');

/**
 * Verification code format validation
 */
const codeSchema = z
  .string()
  .length(6, '验证码必须是6位数字')
  .regex(/^\d{6}$/, '验证码必须是6位数字');

/**
 * Send code request
 * FR-011: Must include CAPTCHA token
 */
const sendCodeInputSchema = z.object({
  phone: phoneSchema,
  captchaToken: z.string().min(1, '请完成人机验证'),
});

/**
 * Verify code request
 */
const verifyCodeInputSchema = z.object({
  phone: phoneSchema,
  code: codeSchema,
});

// ============================================
// Constants
// ============================================

const SMS_AUTH_CONSTANTS = {
  /** Code length */
  CODE_LENGTH: 6,
  /** Code validity period (seconds) */
  CODE_TTL: 300, // 5 minutes
  /** Send interval (seconds) */
  SEND_INTERVAL: 60,
  /** Max sends per hour */
  HOURLY_LIMIT: 5,
  /** Max verification attempts */
  MAX_ATTEMPTS: 5,
  /** Lockout duration (seconds) */
  LOCKOUT_DURATION: 900, // 15 minutes
  /** Distributed lock timeout (seconds) */
  LOCK_TTL: 10,
} as const;

import { verifyCaptcha, verifyCaptchaDev } from '~/server/services/aliyun-captcha';
import { aliyunSmsService } from '~/server/services/aliyun-sms';
import {
  createAuditContext,
  logSendCode,
  logVerifyCode,
  SmsAuthErrorCodes,
} from '~/server/services/audit-log';
// Import services
import { hashPhone, isValidPhone, maskPhone } from '~/server/services/phone-crypto';
import {
  acquireLock,
  checkRateLimit,
  getLockoutTime,
  getWaitTime,
  lockPhone,
  recordSend,
} from '~/server/services/rate-limiter';
import {
  generateCode,
  markCodeUsed,
  storeCode,
  verifyCode as verifyStoredCode,
} from '~/server/services/verification-code';

export const smsAuthRouter = createTRPCRouter({
  /**
   * Send verification code to phone number
   *
   * Flow:
   * 1. Validate phone format
   * 2. Verify CAPTCHA token
   * 3. Acquire distributed lock
   * 4. Check rate limits
   * 5. Generate 6-digit code
   * 6. Store code hash in Redis
   * 7. Send SMS via Aliyun
   * 8. Record send for rate limiting
   * 9. Release lock
   * 10. Return unified response (FR-016: don't reveal registration status)
   */
  sendCode: publicProcedure.input(sendCodeInputSchema).mutation(async ({ input, ctx }) => {
    const { phone, captchaToken } = input;
    const maskedPhone = maskPhone(phone);
    const auditContext = createAuditContext(phone, ctx.headers);

    // 1. Validate phone format
    if (!isValidPhone(phone)) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: '请输入有效的中国大陆手机号',
      });
    }

    // 2. Verify CAPTCHA token
    // Use dev mode verification in non-production environments
    const captchaVerifier =
      process.env.NODE_ENV === 'production' ? verifyCaptcha : verifyCaptchaDev;
    const captchaResult = await captchaVerifier(captchaToken);

    if (!captchaResult.valid) {
      console.warn('[SMS-Auth] CAPTCHA verification failed', {
        phone: maskedPhone,
        error: captchaResult.error,
      });
      logSendCode('FAILED', auditContext, SmsAuthErrorCodes.CAPTCHA_INVALID);
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: '人机验证失败，请重试',
      });
    }

    // Get phone hash for all subsequent operations
    const phoneHash = hashPhone(phone);

    // 3. Acquire distributed lock
    const lock = await acquireLock(phoneHash, 'send');
    if (!lock.acquired) {
      throw new TRPCError({
        code: 'TOO_MANY_REQUESTS',
        message: '请求处理中，请稍后重试',
      });
    }

    try {
      // 4. Check rate limits
      const rateLimitResult = await checkRateLimit(phoneHash);

      if (!rateLimitResult.allowed) {
        if (rateLimitResult.reason === 'locked') {
          logSendCode('FAILED', auditContext, SmsAuthErrorCodes.PHONE_LOCKED);
          throw new TRPCError({
            code: 'TOO_MANY_REQUESTS',
            message: `操作过于频繁，请 ${rateLimitResult.waitSeconds} 秒后重试`,
          });
        }

        if (rateLimitResult.reason === 'interval') {
          // Note: This returns success to prevent enumeration, but we don't log as success
          // because no code was actually sent
          return {
            success: true,
            message: '验证码已发送，请查收短信',
            cooldownSeconds: rateLimitResult.waitSeconds,
          };
        }

        if (rateLimitResult.reason === 'hourly_limit') {
          logSendCode('FAILED', auditContext, SmsAuthErrorCodes.RATE_LIMIT_HOURLY);
          throw new TRPCError({
            code: 'TOO_MANY_REQUESTS',
            message: '发送次数已达上限，请1小时后再试',
          });
        }
      }

      // 5. Generate 6-digit code
      // Support development mode with fixed code
      const code = process.env.DEV_SMS_CODE || generateCode();

      // 6. Store code hash in Redis
      await storeCode(phoneHash, code);

      // 7. Send SMS via Aliyun (skip in dev mode if DEV_SMS_CODE is set)
      if (!process.env.DEV_SMS_CODE) {
        const smsResult = await aliyunSmsService.sendVerificationCode(phone, code);

        if (!smsResult.success) {
          console.error('[SMS-Auth] Failed to send SMS', {
            phone: maskedPhone,
            error: smsResult.message,
          });
          logSendCode('FAILED', auditContext, SmsAuthErrorCodes.SMS_SEND_FAILED);
          throw new TRPCError({
            code: 'INTERNAL_SERVER_ERROR',
            message: '短信发送失败，请稍后重试',
          });
        }

        console.info('[SMS-Auth] SMS sent successfully', {
          phone: maskedPhone,
          bizId: smsResult.bizId,
        });
      } else {
        console.info('[SMS-Auth] DEV MODE - SMS skipped', {
          phone: maskedPhone,
          code: code,
        });
      }

      // 8. Record send for rate limiting
      await recordSend(phoneHash);

      // 9. Log successful send
      logSendCode('SUCCESS', auditContext);

      // 10. Return unified response (FR-016: don't reveal registration status)
      return {
        success: true,
        message: '验证码已发送，请查收短信',
        cooldownSeconds: SMS_AUTH_CONSTANTS.SEND_INTERVAL,
      };
    } finally {
      // 9. Release lock
      await lock.release();
    }
  }),

  /**
   * Verify verification code
   *
   * Flow:
   * 1. Validate input
   * 2. Acquire distributed lock
   * 3. Call verification-code.verifyCode()
   * 4. If valid, mark code as used
   * 5. If too many attempts, lock phone
   * 6. Release lock
   * 7. Return result with remaining attempts
   */
  verifyCode: publicProcedure.input(verifyCodeInputSchema).mutation(async ({ input, ctx }) => {
    const { phone, code } = input;
    const maskedPhone = maskPhone(phone);
    const auditContext = createAuditContext(phone, ctx.headers);

    // 1. Validate input
    if (!isValidPhone(phone)) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: '请输入有效的中国大陆手机号',
      });
    }

    const phoneHash = hashPhone(phone);

    // Check if phone is locked
    const lockoutTime = await getLockoutTime(phoneHash);
    if (lockoutTime > 0) {
      logVerifyCode('FAILED', auditContext, SmsAuthErrorCodes.PHONE_LOCKED);
      return {
        success: false,
        message: `验证失败次数过多，请 ${lockoutTime} 秒后重试`,
        lockoutSeconds: lockoutTime,
      };
    }

    // 2. Acquire distributed lock
    const lock = await acquireLock(phoneHash, 'verify');
    if (!lock.acquired) {
      throw new TRPCError({
        code: 'TOO_MANY_REQUESTS',
        message: '请求处理中，请稍后重试',
      });
    }

    try {
      // 3. Call verification-code.verifyCode()
      const verifyResult = await verifyStoredCode(phoneHash, code);

      if (verifyResult.valid) {
        // 4. If valid, mark code as used
        await markCodeUsed(phoneHash);

        console.info('[SMS-Auth] Code verified successfully', {
          phone: maskedPhone,
        });

        // Log successful verification
        logVerifyCode('SUCCESS', auditContext);

        return {
          success: true,
          message: '验证成功',
        };
      }

      // Handle different failure reasons
      switch (verifyResult.reason) {
        case 'expired':
          console.warn('[SMS-Auth] Code expired', { phone: maskedPhone });
          logVerifyCode('FAILED', auditContext, SmsAuthErrorCodes.CODE_EXPIRED);
          return {
            success: false,
            message: '验证码已过期，请重新获取',
          };

        case 'used':
          console.warn('[SMS-Auth] Code already used', { phone: maskedPhone });
          logVerifyCode('FAILED', auditContext, SmsAuthErrorCodes.CODE_USED);
          return {
            success: false,
            message: '验证码已使用，请重新获取',
          };

        case 'too_many_attempts':
          // 5. If too many attempts, lock phone
          await lockPhone(phoneHash);
          console.warn('[SMS-Auth] Too many attempts, phone locked', {
            phone: maskedPhone,
          });
          logVerifyCode('FAILED', auditContext, SmsAuthErrorCodes.PHONE_LOCKED, 0);
          return {
            success: false,
            message: `验证失败次数过多，请 ${SMS_AUTH_CONSTANTS.LOCKOUT_DURATION} 秒后重试`,
            remainingAttempts: 0,
            lockoutSeconds: SMS_AUTH_CONSTANTS.LOCKOUT_DURATION,
          };

        default:
          // Handles 'invalid' and any other unexpected reasons
          console.warn('[SMS-Auth] Invalid code', {
            phone: maskedPhone,
            remainingAttempts: verifyResult.remainingAttempts,
          });
          logVerifyCode(
            'FAILED',
            auditContext,
            SmsAuthErrorCodes.CODE_INVALID,
            verifyResult.remainingAttempts
          );
          return {
            success: false,
            message: '验证码错误，请重新输入',
            remainingAttempts: verifyResult.remainingAttempts,
          };
      }
    } finally {
      // 6. Release lock
      await lock.release();
    }
  }),

  /**
   * Get send status for a phone number
   *
   * Flow:
   * 1. Get phone hash
   * 2. Check wait time
   * 3. Return canSend and cooldownSeconds
   */
  getSendStatus: publicProcedure
    .input(z.object({ phone: phoneSchema }))
    .query(async ({ input }) => {
      const { phone } = input;

      // 1. Validate and hash phone
      if (!isValidPhone(phone)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: '请输入有效的中国大陆手机号',
        });
      }

      const phoneHash = hashPhone(phone);

      // 2. Check wait time
      const waitTime = await getWaitTime(phoneHash);

      // 3. Return canSend and cooldownSeconds
      return {
        canSend: waitTime === 0,
        cooldownSeconds: waitTime,
      };
    }),
});
