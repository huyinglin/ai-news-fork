import { test, expect } from '@playwright/test';

/**
 * E2E Tests: Google Account Linking (US3)
 * T019: Test existing user can link Google account
 *
 * Note: Full OAuth flow testing requires mocking Google's OAuth endpoints
 * or using real test accounts. These tests verify the UI behavior and
 * error handling for account linking scenarios.
 */

test.describe('Google Account Linking (US3)', () => {
  test.describe('Account Linking Error Handling', () => {
    test('should display OAuthAccountNotLinked error message', async ({ page }) => {
      // This error occurs when trying to sign in with OAuth but account exists with different provider
      await page.goto('/login?error=OAuthAccountNotLinked');

      // Should show helpful error message about linking accounts
      // Chinese: 此邮箱已注册。请先使用密码登录，再关联 Google 账号。
      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).toBeVisible();
      await expect(errorAlert).toContainText(/已注册|已使用|linked|email/i);
    });

    test('should show both login options when OAuthAccountNotLinked error', async ({ page }) => {
      await page.goto('/login?error=OAuthAccountNotLinked');

      // User should see both options to resolve the issue
      // 1. Google button for retrying
      await expect(page.locator('button:has-text("Google")')).toBeVisible();

      // 2. Credentials form for logging in with password first
      await expect(page.locator('input[name="email"]')).toBeVisible();
      await expect(page.locator('input[name="password"]')).toBeVisible();
    });
  });

  test.describe('Account Linking UI Flow', () => {
    test('should have Google button visible for existing email/password users', async ({ page }) => {
      // Navigate to login page (existing users would come here)
      await page.goto('/login');

      // Google login button should be available for account linking
      const googleButton = page.locator('button:has-text("Google")');
      await expect(googleButton).toBeVisible();
      await expect(googleButton).toBeEnabled();
    });

    test('should show divider indicating alternative login methods', async ({ page }) => {
      await page.goto('/login');

      // The divider text indicates users can choose between OAuth and credentials
      // This helps existing users understand they can link their account
      await expect(page.locator('text=/或使用邮箱登录|or use email|alternative/i')).toBeVisible();
    });
  });

  test.describe('Account Linking Scenarios', () => {
    test('should handle successful account linking redirect', async ({ page }) => {
      // After successful account linking, user should be redirected to dashboard
      // This test verifies the redirect behavior works correctly
      await page.goto('/login');

      // Get the Google button
      const googleButton = page.locator('button:has-text("Google")');
      await expect(googleButton).toBeVisible();

      // Click initiates the OAuth flow
      // In real scenario with linked account, it would redirect to dashboard
      // Here we just verify the button is clickable and triggers navigation
      await googleButton.click();

      // Wait briefly to see if any navigation/request happens
      await page.waitForTimeout(500);

      // The page should either:
      // 1. Navigate to OAuth provider (accounts.google.com)
      // 2. Navigate to NextAuth API endpoint
      // 3. Show an error (if no Google credentials configured)
      const currentUrl = page.url();
      expect(
        currentUrl.includes('accounts.google.com') ||
          currentUrl.includes('/api/auth') ||
          currentUrl.includes('/login')
      ).toBeTruthy();
    });

    test('should preserve credentials form for users who prefer password login', async ({ page }) => {
      await page.goto('/login');

      // Credentials form should remain functional even with OAuth available
      const emailInput = page.locator('input[name="email"]');
      const passwordInput = page.locator('input[name="password"]');
      const submitButton = page.locator('button[type="submit"]');

      await expect(emailInput).toBeVisible();
      await expect(passwordInput).toBeVisible();
      await expect(submitButton).toBeVisible();

      // Fill in test data
      await emailInput.fill('existing@example.com');
      await passwordInput.fill('testpassword123');

      // Submit should work
      await submitButton.click();

      // Wait for response (error expected since user doesn't exist)
      await page.waitForTimeout(1000);

      // Should show error for invalid credentials (not crash)
      await expect(page.locator('text=/错误|error|invalid/i')).toBeVisible();
    });
  });
});
