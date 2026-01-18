/**
 * NextAuth Phone Provider for SMS Login
 * T006-FR007: Custom Credentials Provider for phone number + SMS code authentication
 */

import CredentialsProvider from 'next-auth/providers/credentials';
import { z } from 'zod';

import { db } from '~/server/db';
import {
  type AuditContext,
  logLoginFailed,
  logLoginSuccess,
  SmsAuthErrorCodes,
} from '~/server/services/audit-log';
import { encryptPhone, hashPhone, maskPhone } from '~/server/services/phone-crypto';
import { markCodeUsed, verifyCode } from '~/server/services/verification-code';

/**
 * Zod schema for phone login credentials
 * - phone: Chinese mainland format (11 digits, starts with 1[3-9])
 * - code: 6-digit verification code
 */
const phoneCredentialsSchema = z.object({
  phone: z.string().regex(/^1[3-9]\d{9}$/, 'Invalid phone number format'),
  code: z.string().regex(/^\d{6}$/, 'Code must be 6 digits'),
});

/**
 * Create Phone Provider for NextAuth
 * Factory function that returns a configured CredentialsProvider for phone/SMS login
 */
export function createPhoneProvider() {
  return CredentialsProvider({
    id: 'phone',
    name: 'Phone',
    credentials: {
      phone: { label: 'Phone', type: 'text', placeholder: '13800138000' },
      code: { label: 'Code', type: 'text', placeholder: '123456' },
    },
    async authorize(credentials, request) {
      // Step 1: Validate input using zod schema
      const parsed = phoneCredentialsSchema.safeParse(credentials);
      if (!parsed.success) {
        console.warn('[AUTH:Phone] Validation failed', {
          errors: parsed.error.flatten().fieldErrors,
        });
        return null;
      }

      const { phone, code } = parsed.data;
      const maskedPhone = maskPhone(phone);

      // Create audit context from request headers
      const headers = request?.headers;
      const auditContext: AuditContext = {
        phone,
        ip:
          headers?.get('x-forwarded-for')?.split(',')[0]?.trim() ??
          headers?.get('x-real-ip') ??
          'unknown',
        userAgent: headers?.get('user-agent') ?? undefined,
      };

      // Step 2: Hash phone for lookups
      const phoneHash = hashPhone(phone);

      // Step 3: Verify the SMS code
      const verificationResult = await verifyCode(phoneHash, code);

      if (!verificationResult.valid) {
        console.warn('[AUTH:Phone] Verification failed', {
          phone: maskedPhone,
          reason: verificationResult.reason,
          remainingAttempts: verificationResult.remainingAttempts,
        });

        // Map verification failure reason to error code
        const errorCode =
          verificationResult.reason === 'expired'
            ? SmsAuthErrorCodes.CODE_EXPIRED
            : verificationResult.reason === 'used'
              ? SmsAuthErrorCodes.CODE_USED
              : verificationResult.reason === 'too_many_attempts'
                ? SmsAuthErrorCodes.PHONE_LOCKED
                : SmsAuthErrorCodes.CODE_INVALID;

        logLoginFailed(auditContext, errorCode);
        return null;
      }

      // Step 4: Mark code as used after successful verification
      await markCodeUsed(phoneHash);

      // Step 5: Look up existing PhoneCredential
      const existingCredential = await db.phoneCredential.findUnique({
        where: { phoneHash },
        include: { user: true },
      });

      if (existingCredential) {
        // Step 7: Returning user - update lastUsedAt
        await db.phoneCredential.update({
          where: { id: existingCredential.id },
          data: { lastUsedAt: new Date() },
        });

        console.info('[AUTH:Phone] Login successful (returning user)', {
          userId: existingCredential.user.id,
          phone: maskedPhone,
        });

        // Log successful login for returning user
        logLoginSuccess(auditContext, existingCredential.user.id, false);

        return {
          id: existingCredential.user.id,
          name: existingCredential.user.name,
          email: existingCredential.user.email,
          image: existingCredential.user.image,
        };
      }

      // Step 8: New user registration (FR-007)
      const phoneLast4 = phone.slice(-4);
      const generatedName = `用户_${phoneLast4}`;

      // Create new user and phone credential in a transaction
      const newUser = await db.$transaction(async (tx) => {
        // Create User with generated name
        const user = await tx.user.create({
          data: {
            name: generatedName,
            // email is optional for phone users
          },
        });

        // Create PhoneCredential with encrypted phone
        await tx.phoneCredential.create({
          data: {
            userId: user.id,
            phoneEncrypted: encryptPhone(phone),
            phoneHash,
            phoneLast4,
          },
        });

        return user;
      });

      console.info('[AUTH:Phone] Registration successful (new user)', {
        userId: newUser.id,
        phone: maskedPhone,
        generatedName,
      });

      // Log successful login for new user (registration)
      logLoginSuccess(auditContext, newUser.id, true);

      return {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        image: newUser.image,
      };
    },
  });
}

export default createPhoneProvider;
