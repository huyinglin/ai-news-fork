/**
 * Audit Log Service
 * T022: Record authentication events with data masking (FR-017)
 *
 * This service provides structured audit logging for SMS authentication events.
 * Phone numbers are automatically masked to protect user privacy.
 */

import { maskPhone } from './phone-crypto';

// ============================================
// Error Codes (aligned with sms-auth contracts)
// ============================================

/**
 * SMS Authentication Error Codes
 * Used for audit logging to identify failure reasons
 */
export const SmsAuthErrorCodes = {
  // CAPTCHA errors
  CAPTCHA_REQUIRED: 'CAPTCHA_REQUIRED',
  CAPTCHA_INVALID: 'CAPTCHA_INVALID',

  // Phone format errors
  PHONE_INVALID: 'PHONE_INVALID',

  // Rate limiting errors
  RATE_LIMIT_INTERVAL: 'RATE_LIMIT_INTERVAL', // 60-second interval limit
  RATE_LIMIT_HOURLY: 'RATE_LIMIT_HOURLY', // 5 per hour limit
  PHONE_LOCKED: 'PHONE_LOCKED', // Phone is locked

  // Verification code errors
  CODE_INVALID: 'CODE_INVALID', // Wrong code
  CODE_EXPIRED: 'CODE_EXPIRED', // Code expired
  CODE_USED: 'CODE_USED', // Code already used

  // System errors
  SMS_SEND_FAILED: 'SMS_SEND_FAILED', // SMS send failure
  SYSTEM_ERROR: 'SYSTEM_ERROR', // Generic system error
} as const;

export type SmsAuthErrorCode = (typeof SmsAuthErrorCodes)[keyof typeof SmsAuthErrorCodes];

// ============================================
// Types
// ============================================

export type AuditAction = 'SEND_CODE' | 'VERIFY_CODE' | 'LOGIN_SUCCESS' | 'LOGIN_FAILED';
export type AuditResult = 'SUCCESS' | 'FAILED';

export interface AuditLogEntry {
  action: AuditAction;
  phoneMasked: string;
  ip: string;
  userAgent?: string;
  result: AuditResult;
  errorCode?: SmsAuthErrorCode | string;
  metadata?: Record<string, unknown>;
  timestamp: Date;
}

export interface AuditContext {
  phone: string;
  ip: string;
  userAgent?: string;
}

// ============================================
// Helper Functions
// ============================================

/**
 * Extract client IP from request headers
 * Handles common proxy headers (x-forwarded-for, x-real-ip)
 */
export function getClientIp(headers: Headers): string {
  // Check x-forwarded-for first (may contain comma-separated list)
  const forwardedFor = headers.get('x-forwarded-for');
  if (forwardedFor) {
    // Take the first IP in the chain (original client)
    const firstIp = forwardedFor.split(',')[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  // Check x-real-ip (set by some proxies like nginx)
  const realIp = headers.get('x-real-ip');
  if (realIp) {
    return realIp;
  }

  // Fallback for direct connections (rare in production)
  return 'unknown';
}

/**
 * Extract user agent from request headers
 */
export function getUserAgent(headers: Headers): string | undefined {
  return headers.get('user-agent') ?? undefined;
}

/**
 * Create audit context from tRPC request headers
 */
export function createAuditContext(phone: string, headers: Headers): AuditContext {
  return {
    phone,
    ip: getClientIp(headers),
    userAgent: getUserAgent(headers),
  };
}

// ============================================
// Core Logging Function
// ============================================

/**
 * Log an authentication audit event
 *
 * Phone numbers are automatically masked for privacy.
 * Uses structured JSON logging for easy parsing by log aggregation tools.
 *
 * @param action - The type of authentication action
 * @param result - Whether the action succeeded or failed
 * @param context - Request context (phone, IP, user agent)
 * @param options - Additional options (error code, metadata)
 */
export function logAuditEvent(
  action: AuditAction,
  result: AuditResult,
  context: AuditContext,
  options?: {
    errorCode?: SmsAuthErrorCode | string;
    metadata?: Record<string, unknown>;
  }
): void {
  const entry: AuditLogEntry = {
    action,
    phoneMasked: maskPhone(context.phone),
    ip: context.ip,
    userAgent: context.userAgent,
    result,
    errorCode: options?.errorCode,
    metadata: options?.metadata,
    timestamp: new Date(),
  };

  // Log to console in structured format
  // Failed events are logged as warnings for easier alerting
  const logLevel = result === 'FAILED' ? 'warn' : 'info';
  console[logLevel]('[SMS_AUTH_AUDIT]', JSON.stringify(entry));

  // Future enhancements:
  // - Store in database (AuditLog table) for compliance
  // - Send to external logging service (Datadog, Splunk, etc.)
  // - Emit to message queue for real-time monitoring
}

// ============================================
// Convenience Functions
// ============================================

/**
 * Log a send verification code event
 *
 * @param result - SUCCESS if code sent, FAILED if error
 * @param context - Request context
 * @param errorCode - Error code if failed (e.g., RATE_LIMIT_INTERVAL)
 */
export function logSendCode(
  result: AuditResult,
  context: AuditContext,
  errorCode?: SmsAuthErrorCode | string
): void {
  logAuditEvent('SEND_CODE', result, context, { errorCode });
}

/**
 * Log a verify code event
 *
 * @param result - SUCCESS if code valid, FAILED if invalid/expired
 * @param context - Request context
 * @param errorCode - Error code if failed (e.g., CODE_INVALID)
 * @param remainingAttempts - Remaining attempts before lockout
 */
export function logVerifyCode(
  result: AuditResult,
  context: AuditContext,
  errorCode?: SmsAuthErrorCode | string,
  remainingAttempts?: number
): void {
  logAuditEvent('VERIFY_CODE', result, context, {
    errorCode,
    metadata: remainingAttempts !== undefined ? { remainingAttempts } : undefined,
  });
}

/**
 * Log a successful login event
 *
 * @param context - Request context
 * @param userId - The authenticated user's ID
 * @param isNewUser - True if this was a new user registration
 */
export function logLoginSuccess(context: AuditContext, userId: string, isNewUser: boolean): void {
  logAuditEvent('LOGIN_SUCCESS', 'SUCCESS', context, {
    metadata: { userId, isNewUser },
  });
}

/**
 * Log a failed login event
 *
 * @param context - Request context
 * @param errorCode - Reason for failure (e.g., CODE_INVALID)
 */
export function logLoginFailed(context: AuditContext, errorCode: SmsAuthErrorCode | string): void {
  logAuditEvent('LOGIN_FAILED', 'FAILED', context, { errorCode });
}

// ============================================
// Default Export
// ============================================

export default {
  logAuditEvent,
  logSendCode,
  logVerifyCode,
  logLoginSuccess,
  logLoginFailed,
  getClientIp,
  getUserAgent,
  createAuditContext,
};
