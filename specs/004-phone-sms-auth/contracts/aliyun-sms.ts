/**
 * Aliyun SMS Service Contract
 *
 * Phase: 1 | Date: 2026-01-04 | Plan: ../plan.md
 *
 * 阿里云短信服务和智能验证服务接口定义
 */

// ============================================
// SMS Service Interfaces
// ============================================

/**
 * 短信发送请求
 */
export interface SendSmsRequest {
  /** 目标手机号 */
  phoneNumber: string;
  /** 短信签名 */
  signName: string;
  /** 模板CODE */
  templateCode: string;
  /** 模板变量 */
  templateParam: Record<string, string>;
}

/**
 * 短信发送响应
 */
export interface SendSmsResponse {
  /** 是否成功 */
  success: boolean;
  /** 发送回执ID */
  bizId?: string;
  /** 请求ID */
  requestId?: string;
  /** 错误码 */
  code?: string;
  /** 错误信息 */
  message?: string;
}

/**
 * 阿里云短信服务接口
 */
export interface IAliyunSmsService {
  /**
   * 发送短信验证码
   *
   * @param phone - 目标手机号
   * @param code - 验证码
   * @returns 发送结果
   */
  sendVerificationCode(phone: string, code: string): Promise<SendSmsResponse>;
}

// ============================================
// CAPTCHA Service Interfaces
// ============================================

/**
 * 验证码验证请求
 */
export interface VerifyCaptchaRequest {
  /** 客户端返回的验证 token */
  captchaToken: string;
  /** 场景ID (可选) */
  sceneId?: string;
}

/**
 * 验证码验证响应
 */
export interface VerifyCaptchaResponse {
  /** 是否验证通过 */
  valid: boolean;
  /** 验证结果码 (T001 = 成功) */
  verifyCode?: string;
  /** 验证会话ID */
  certifyId?: string;
  /** 错误信息 */
  error?: string;
}

/**
 * 阿里云智能验证服务接口
 */
export interface IAliyunCaptchaService {
  /**
   * 验证人机验证结果
   *
   * @param request - 验证请求
   * @returns 验证结果
   */
  verify(request: VerifyCaptchaRequest): Promise<VerifyCaptchaResponse>;
}

// ============================================
// Service Factory Types
// ============================================

/**
 * 阿里云服务配置
 */
export interface AliyunServiceConfig {
  /** AccessKey ID */
  accessKeyId: string;
  /** AccessKey Secret */
  accessKeySecret: string;
  /** SMS 服务端点 */
  smsEndpoint?: string;
  /** CAPTCHA 服务端点 */
  captchaEndpoint?: string;
  /** SMS 签名 */
  smsSignName?: string;
  /** SMS 模板CODE */
  smsTemplateCode?: string;
  /** CAPTCHA 场景ID */
  captchaSceneId?: string;
}

/**
 * 服务工厂接口
 */
export interface IAliyunServiceFactory {
  createSmsService(): IAliyunSmsService;
  createCaptchaService(): IAliyunCaptchaService;
}

// ============================================
// Error Types
// ============================================

/**
 * 阿里云服务错误
 */
export class AliyunServiceError extends Error {
  constructor(
    public readonly service: 'SMS' | 'CAPTCHA',
    public readonly code: string,
    message: string
  ) {
    super(`[Aliyun ${service}] ${code}: ${message}`);
    this.name = 'AliyunServiceError';
  }
}

// ============================================
// Constants
// ============================================

export const ALIYUN_SMS_CONSTANTS = {
  /** 默认端点 */
  DEFAULT_ENDPOINT: 'dysmsapi.aliyuncs.com',

  /** 成功响应码 */
  SUCCESS_CODE: 'OK',

  /** 常见错误码 */
  ERROR_CODES: {
    /** 签名不存在或被禁用 */
    SIGN_NOT_FOUND: 'isv.SMS_SIGNATURE_ILLEGAL',
    /** 模板不存在或被禁用 */
    TEMPLATE_NOT_FOUND: 'isv.SMS_TEMPLATE_ILLEGAL',
    /** 手机号格式错误 */
    PHONE_INVALID: 'isv.MOBILE_NUMBER_ILLEGAL',
    /** 业务限流 */
    BUSINESS_LIMIT: 'isv.BUSINESS_LIMIT_CONTROL',
    /** 账户余额不足 */
    INSUFFICIENT_BALANCE: 'isv.ACCOUNT_NOT_EXISTS',
  },
} as const;

export const ALIYUN_CAPTCHA_CONSTANTS = {
  /** 中国区端点 */
  CHINA_ENDPOINT: 'captcha.cn-shanghai.aliyuncs.com',

  /** 国际区端点 */
  INTERNATIONAL_ENDPOINT: 'captcha.ap-southeast-1.aliyuncs.com',

  /** 验证结果码 */
  VERIFY_CODES: {
    /** 验证通过 */
    SUCCESS: 'T001',
    /** 验证失败 */
    FAILED: 'F001',
    /** token 无效 */
    INVALID_TOKEN: 'F002',
    /** token 过期 */
    TOKEN_EXPIRED: 'F003',
  },
} as const;

// ============================================
// Environment Variables Schema
// ============================================

/**
 * 环境变量 Schema (用于 env.js 扩展)
 *
 * 需要在 src/env.js 中添加:
 *
 * ```typescript
 * // 阿里云短信服务
 * ALIYUN_ACCESS_KEY_ID: z.string().min(1),
 * ALIYUN_ACCESS_KEY_SECRET: z.string().min(1),
 * ALIYUN_SMS_SIGN_NAME: z.string().min(1),
 * ALIYUN_SMS_TEMPLATE: z.string().regex(/^SMS_\d+$/),
 *
 * // 阿里云智能验证
 * ALIYUN_CAPTCHA_SCENE_ID: z.string().optional(),
 *
 * // 手机号加密
 * PHONE_ENCRYPTION_KEY: z.string().length(64),
 * PHONE_HASH_SALT: z.string().min(1),
 * ```
 */
export const ENV_VARIABLES = {
  SMS: [
    'ALIYUN_ACCESS_KEY_ID',
    'ALIYUN_ACCESS_KEY_SECRET',
    'ALIYUN_SMS_SIGN_NAME',
    'ALIYUN_SMS_TEMPLATE',
  ],
  CAPTCHA: [
    'ALIYUN_CAPTCHA_SCENE_ID', // 可选
  ],
  CRYPTO: ['PHONE_ENCRYPTION_KEY', 'PHONE_HASH_SALT'],
} as const;
