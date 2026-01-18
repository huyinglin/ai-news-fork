/**
 * Contract: NextAuth.js Google Provider Configuration
 * Feature: 002-google-auth
 *
 * This contract defines the expected shape of the auth configuration
 * after adding Google OAuth support.
 */

import type { NextAuthConfig } from 'next-auth';

/**
 * Google OAuth profile response shape
 */
export interface GoogleProfile {
  sub: string; // Google user ID
  name: string;
  given_name?: string;
  family_name?: string;
  picture?: string; // Profile picture URL
  email: string;
  email_verified: boolean;
  locale?: string;
}

/**
 * Expected auth configuration structure
 */
export const authConfigContract = {
  providers: [
    // Existing credentials provider
    {
      name: 'credentials',
      type: 'credentials',
    },
    // New Google provider
    {
      id: 'google',
      name: 'Google',
      type: 'oidc',
    },
  ],

  callbacks: {
    /**
     * signIn callback - validates Google email is verified
     * @returns true if sign-in should proceed, false to deny
     */
    signIn: async ({ account, profile }) => {
      if (account?.provider === 'google') {
        const googleProfile = profile as GoogleProfile;
        // FR-009: Validate email is verified
        return googleProfile.email_verified === true;
      }
      return true;
    },

    /**
     * jwt callback - includes user ID in token
     */
    jwt: ({ token, user }) => {
      if (user) {
        token.sub = user.id;
      }
      return token;
    },

    /**
     * session callback - includes user ID in session
     */
    session: ({ session, token }) => {
      if (token && session.user) {
        session.user.id = token.sub!;
      }
      return session;
    },
  },

  session: {
    strategy: 'jwt' as const,
    maxAge: 7 * 24 * 60 * 60, // 7 days (SC-005)
  },

  pages: {
    signIn: '/login',
    error: '/login',
  },
} satisfies Partial<NextAuthConfig>;

/**
 * Environment variables required for Google OAuth
 */
export interface GoogleOAuthEnvVars {
  AUTH_GOOGLE_ID: string;
  AUTH_GOOGLE_SECRET: string;
}

/**
 * Error types that can occur during Google OAuth
 */
export type GoogleAuthError =
  | 'OAuthAccountNotLinked' // Email exists but not linked to Google
  | 'OAuthCallbackError' // Error during callback
  | 'OAuthSignin' // Error starting OAuth flow
  | 'EmailNotVerified' // Google email not verified
  | 'AccessDenied'; // User denied consent

/**
 * Expected behavior specifications
 */
export const behaviorSpecs = {
  // FR-001: Login button display
  loginButtonVisible: true,

  // FR-002: Redirect to Google consent
  redirectToGoogle: true,

  // FR-003: Handle OAuth callback
  callbackHandled: true,

  // FR-004: Retrieve profile info
  profileRetrieved: ['email', 'name', 'picture'],

  // FR-005: Auto-create new users
  autoCreateUser: true,

  // FR-006: Link to existing accounts by email
  linkByEmail: true,

  // FR-007: Establish session after auth
  sessionEstablished: true,

  // FR-008: Handle errors gracefully
  errorHandling: true,

  // FR-009: Validate email is verified
  emailVerificationRequired: true,

  // FR-010: Store profile picture
  storeProfilePicture: true,

  // FR-011: Support logout
  logoutSupported: true,
};
