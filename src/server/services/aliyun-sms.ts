/**
 * Aliyun SMS Service
 * T007: Integration with Aliyun SMS SDK for sending verification codes
 */

import Dysmsapi20170525, { SendSmsRequest } from '@alicloud/dysmsapi20170525';
import * as OpenApi from '@alicloud/openapi-client';
import * as Util from '@alicloud/tea-util';

// ============================================
// Type Definitions (from contracts/aliyun-sms.ts)
// ============================================

/**
 * SMS send response
 */
export interface SendSmsResponse {
  /** Whether the operation was successful */
  success: boolean;
  /** Send receipt ID */
  bizId?: string;
  /** Request ID */
  requestId?: string;
  /** Error code */
  code?: string;
  /** Error message */
  message?: string;
}

/**
 * Aliyun SMS service interface
 */
export interface IAliyunSmsService {
  /**
   * Send SMS verification code
   *
   * @param phone - Target phone number
   * @param code - Verification code
   * @returns Send result
   */
  sendVerificationCode(phone: string, code: string): Promise<SendSmsResponse>;
}

// ============================================
// Constants
// ============================================

export const ALIYUN_SMS_CONSTANTS = {
  /** Default endpoint */
  DEFAULT_ENDPOINT: 'dysmsapi.aliyuncs.com',

  /** Success response code */
  SUCCESS_CODE: 'OK',

  /** Common error codes */
  ERROR_CODES: {
    /** Signature does not exist or is disabled */
    SIGN_NOT_FOUND: 'isv.SMS_SIGNATURE_ILLEGAL',
    /** Template does not exist or is disabled */
    TEMPLATE_NOT_FOUND: 'isv.SMS_TEMPLATE_ILLEGAL',
    /** Invalid phone number format */
    PHONE_INVALID: 'isv.MOBILE_NUMBER_ILLEGAL',
    /** Business rate limiting */
    BUSINESS_LIMIT: 'isv.BUSINESS_LIMIT_CONTROL',
    /** Insufficient account balance */
    INSUFFICIENT_BALANCE: 'isv.ACCOUNT_NOT_EXISTS',
  },
} as const;

// ============================================
// SMS Client Singleton
// ============================================

let smsClient: Dysmsapi20170525 | null = null;

/**
 * Get or create the SMS client singleton
 */
function getSmsClient(): Dysmsapi20170525 {
  if (!smsClient) {
    const accessKeyId = process.env.ALIYUN_ACCESS_KEY_ID;
    const accessKeySecret = process.env.ALIYUN_ACCESS_KEY_SECRET;

    if (!accessKeyId || !accessKeySecret) {
      throw new Error('ALIYUN_ACCESS_KEY_ID and ALIYUN_ACCESS_KEY_SECRET are required');
    }

    const config = new OpenApi.Config({
      accessKeyId,
      accessKeySecret,
    });
    config.endpoint = ALIYUN_SMS_CONSTANTS.DEFAULT_ENDPOINT;

    smsClient = new Dysmsapi20170525(config);
  }

  return smsClient;
}

/**
 * Reset the SMS client (useful for testing or credential rotation)
 */
export function resetSmsClient(): void {
  smsClient = null;
}

// ============================================
// Service Implementation
// ============================================

/**
 * Aliyun SMS Service implementation
 */
export const aliyunSmsService: IAliyunSmsService = {
  async sendVerificationCode(phone: string, code: string): Promise<SendSmsResponse> {
    const signName = process.env.ALIYUN_SMS_SIGN_NAME;
    const templateCode = process.env.ALIYUN_SMS_TEMPLATE;

    if (!signName || !templateCode) {
      throw new Error('ALIYUN_SMS_SIGN_NAME and ALIYUN_SMS_TEMPLATE are required');
    }

    const client = getSmsClient();

    const request = new SendSmsRequest({
      phoneNumbers: phone,
      signName,
      templateCode,
      templateParam: JSON.stringify({ code }),
    });

    const runtime = new Util.RuntimeOptions({});

    try {
      const response = await client.sendSmsWithOptions(request, runtime);

      if (response.body?.code === ALIYUN_SMS_CONSTANTS.SUCCESS_CODE) {
        console.info('[SMS] Verification code sent successfully', {
          phone: `${phone.slice(0, 3)}****${phone.slice(7)}`,
          bizId: response.body?.bizId,
        });

        return {
          success: true,
          bizId: response.body?.bizId,
          requestId: response.body?.requestId,
        };
      }

      console.error('[SMS] Failed to send verification code', {
        phone: `${phone.slice(0, 3)}****${phone.slice(7)}`,
        code: response.body?.code,
        message: response.body?.message,
      });

      return {
        success: false,
        code: response.body?.code,
        message: response.body?.message,
        requestId: response.body?.requestId,
      };
    } catch (error) {
      console.error('[SMS] Error sending verification code', {
        phone: `${phone.slice(0, 3)}****${phone.slice(7)}`,
        error: error instanceof Error ? error.message : String(error),
      });

      return {
        success: false,
        message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  },
};

export default aliyunSmsService;
