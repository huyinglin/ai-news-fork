/**
 * Aliyun CAPTCHA Service
 * T008: Integration with Aliyun Smart Verification (一点即过)
 */

import Captcha20230305, { VerifyIntelligentCaptchaRequest } from '@alicloud/captcha20230305';
import * as OpenApi from '@alicloud/openapi-client';

/**
 * CAPTCHA verification response
 */
export interface CaptchaVerifyResponse {
  valid: boolean;
  verifyCode?: string;
  certifyId?: string;
  error?: string;
}

let captchaClient: Captcha20230305 | null = null;

/**
 * Get or create the CAPTCHA client singleton
 */
function getCaptchaClient(): Captcha20230305 {
  if (!captchaClient) {
    const accessKeyId = process.env.ALIYUN_ACCESS_KEY_ID;
    const accessKeySecret = process.env.ALIYUN_ACCESS_KEY_SECRET;

    if (!accessKeyId || !accessKeySecret) {
      throw new Error('ALIYUN_ACCESS_KEY_ID and ALIYUN_ACCESS_KEY_SECRET are required');
    }

    const config = new OpenApi.Config({
      accessKeyId,
      accessKeySecret,
    });
    // Use China Shanghai endpoint by default
    config.endpoint = 'captcha.cn-shanghai.aliyuncs.com';

    captchaClient = new Captcha20230305(config);
  }

  return captchaClient;
}

/**
 * Verify CAPTCHA token from client
 */
export async function verifyCaptcha(captchaToken: string): Promise<CaptchaVerifyResponse> {
  if (!captchaToken) {
    return {
      valid: false,
      error: 'CAPTCHA token is required',
    };
  }

  const client = getCaptchaClient();
  const sceneId = process.env.ALIYUN_CAPTCHA_SCENE_ID;

  const request = new VerifyIntelligentCaptchaRequest({
    captchaVerifyParam: captchaToken,
    sceneId: sceneId || undefined,
  });

  try {
    const response = await client.verifyIntelligentCaptcha(request);

    const verifyResult = response.body?.result?.verifyResult;
    const verifyCode = response.body?.result?.verifyCode;
    const certifyId = response.body?.result?.certifyId;

    if (verifyResult === true) {
      console.info('[CAPTCHA] Verification passed', {
        certifyId,
        verifyCode,
      });

      return {
        valid: true,
        verifyCode,
        certifyId,
      };
    }

    console.warn('[CAPTCHA] Verification failed', {
      verifyCode,
      certifyId,
    });

    return {
      valid: false,
      verifyCode,
      certifyId,
      error: `Verification failed with code: ${verifyCode}`,
    };
  } catch (error) {
    console.error('[CAPTCHA] Error during verification', {
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      valid: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Mock CAPTCHA verification for development/testing
 * Always returns valid in non-production environments when token is 'test-token'
 */
export async function verifyCaptchaDev(captchaToken: string): Promise<CaptchaVerifyResponse> {
  if (process.env.NODE_ENV === 'production') {
    return verifyCaptcha(captchaToken);
  }

  // In development, accept 'test-token' or any token starting with 'test-'
  if (captchaToken === 'test-token' || captchaToken.startsWith('test-')) {
    return {
      valid: true,
      verifyCode: 'T001',
      certifyId: 'dev-certify-id',
    };
  }

  // Otherwise, try real verification
  return verifyCaptcha(captchaToken);
}

export default { verifyCaptcha, verifyCaptchaDev };
