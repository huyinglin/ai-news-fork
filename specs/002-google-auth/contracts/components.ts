/**
 * Contract: UI Components for Google OAuth
 * Feature: 002-google-auth
 *
 * This contract defines the expected props and behavior for
 * Google authentication UI components.
 */

import type { ReactNode } from 'react';

/**
 * GoogleLoginButton component props
 */
export interface GoogleLoginButtonProps {
  /**
   * Optional callback URL after successful login
   * Defaults to dashboard
   */
  callbackUrl?: string;

  /**
   * Optional CSS class name for styling
   */
  className?: string;

  /**
   * Whether the button is disabled
   */
  disabled?: boolean;

  /**
   * Loading state - shows spinner when true
   */
  loading?: boolean;

  /**
   * Optional children to replace default button content
   */
  children?: ReactNode;
}

/**
 * Expected GoogleLoginButton behavior
 */
export const googleLoginButtonBehavior = {
  /**
   * Default text content
   */
  defaultText: 'Continue with Google',

  /**
   * Loading text content
   */
  loadingText: 'Signing in...',

  /**
   * Icon: Google logo SVG
   */
  icon: 'google-logo',

  /**
   * Click handler should call signIn('google', { callbackUrl })
   */
  onClickBehavior: "signIn('google', { callbackUrl })",

  /**
   * Accessibility requirements
   */
  accessibility: {
    role: 'button',
    ariaLabel: 'Sign in with Google',
  },
};

/**
 * User profile display props (for showing Google profile picture)
 */
export interface UserProfileProps {
  /**
   * User's display name
   */
  name?: string | null;

  /**
   * User's email address
   */
  email?: string | null;

  /**
   * User's profile picture URL (from Google)
   */
  image?: string | null;
}

/**
 * Login page error display
 */
export interface LoginErrorDisplayProps {
  /**
   * Error code from NextAuth
   */
  error?: string | null;
}

/**
 * Error message mapping for Google OAuth errors
 */
export const errorMessages: Record<string, string> = {
  OAuthAccountNotLinked:
    'This email is already registered. Please sign in with your password first, then link your Google account.',
  OAuthCallbackError: 'Authentication failed. Please try again.',
  OAuthSignin: 'Could not start Google sign-in. Please try again.',
  EmailNotVerified: 'Your Google email is not verified. Please verify your email with Google first.',
  AccessDenied: 'Access was denied. Please try again and grant the required permissions.',
  Default: 'An error occurred during sign-in. Please try again.',
};
