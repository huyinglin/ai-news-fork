/**
 * Contract: Environment Variables for Google OAuth
 * Feature: 002-google-auth
 *
 * This contract defines the Zod schema for validating
 * Google OAuth environment variables.
 */

import { z } from 'zod';

/**
 * Server-side environment variables for Google OAuth
 */
export const googleOAuthServerSchema = z.object({
  /**
   * Google OAuth Client ID
   * Format: *.apps.googleusercontent.com
   */
  AUTH_GOOGLE_ID: z
    .string()
    .min(1, 'AUTH_GOOGLE_ID is required')
    .regex(/\.apps\.googleusercontent\.com$/, 'Must be a valid Google Client ID'),

  /**
   * Google OAuth Client Secret
   * Format: GOCSPX-*
   */
  AUTH_GOOGLE_SECRET: z.string().min(1, 'AUTH_GOOGLE_SECRET is required'),
});

/**
 * Client-side environment variables (none required for Google OAuth)
 */
export const googleOAuthClientSchema = z.object({
  // No client-side env vars needed for Google OAuth
  // The provider handles everything server-side
});

/**
 * Inferred types
 */
export type GoogleOAuthServerEnv = z.infer<typeof googleOAuthServerSchema>;
export type GoogleOAuthClientEnv = z.infer<typeof googleOAuthClientSchema>;

/**
 * Example .env file content
 */
export const envExample = `
# Google OAuth Configuration
# Get these from https://console.cloud.google.com/apis/credentials
AUTH_GOOGLE_ID=your-client-id.apps.googleusercontent.com
AUTH_GOOGLE_SECRET=GOCSPX-your-client-secret
`;

/**
 * Required Google Cloud Console settings
 */
export const googleCloudConfig = {
  /**
   * OAuth consent screen settings
   */
  consentScreen: {
    userType: 'External',
    requiredScopes: ['email', 'profile', 'openid'],
    optionalScopes: [],
  },

  /**
   * Authorized redirect URIs
   */
  redirectUris: {
    development: 'http://localhost:3000/api/auth/callback/google',
    production: 'https://your-domain.com/api/auth/callback/google',
  },

  /**
   * Authorized JavaScript origins
   */
  jsOrigins: {
    development: 'http://localhost:3000',
    production: 'https://your-domain.com',
  },
};
