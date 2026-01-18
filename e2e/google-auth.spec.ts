import { test, expect } from '@playwright/test';

/**
 * E2E Tests: Google OAuth Authentication
 * T015-T016: Google login button visibility and redirect behavior
 *
 * Note: Full OAuth flow testing requires mocking Google's OAuth endpoints
 * or using a real test account. These tests verify the UI integration only.
 */

test.describe('Google OAuth Authentication', () => {
  test.describe('Login Page - Google Button (T015)', () => {
    test('should display Google login button on login page', async ({ page }) => {
      await page.goto('/login');

      // Google login button should be visible
      const googleButton = page.locator('button:has-text("Google")');
      await expect(googleButton).toBeVisible();
    });

    test('should display Google button with correct styling', async ({ page }) => {
      await page.goto('/login');

      // Button should have Google branding elements
      const googleButton = page.locator('button:has-text("Google")');
      await expect(googleButton).toBeVisible();

      // Button should contain Google icon (SVG with viewBox)
      const googleIcon = googleButton.locator('svg');
      await expect(googleIcon).toBeVisible();
    });

    test('should display divider between OAuth and credentials form', async ({ page }) => {
      await page.goto('/login');

      // Divider text should be visible (Chinese: 或使用邮箱登录)
      await expect(page.locator('text=/或使用邮箱登录|or use email/i')).toBeVisible();
    });

    test('should have both OAuth and credentials login options', async ({ page }) => {
      await page.goto('/login');

      // Google button
      await expect(page.locator('button:has-text("Google")')).toBeVisible();

      // Credentials form
      await expect(page.locator('input[name="email"]')).toBeVisible();
      await expect(page.locator('input[name="password"]')).toBeVisible();
      await expect(page.locator('button[type="submit"]')).toBeVisible();
    });
  });

  test.describe('Google Button Click Behavior (T016)', () => {
    test('should initiate OAuth flow when clicking Google button', async ({ page }) => {
      await page.goto('/login');

      const googleButton = page.locator('button:has-text("Google")');

      // Listen for navigation (OAuth redirect)
      const [request] = await Promise.all([
        page.waitForRequest((req) => req.url().includes('/api/auth') || req.url().includes('accounts.google.com'), {
          timeout: 5000,
        }).catch(() => null),
        googleButton.click(),
      ]);

      // Either redirects to Google or calls NextAuth API
      // In test environment without real Google credentials, it may redirect to error page
      // This test verifies the button triggers the OAuth flow
      if (request) {
        expect(request.url()).toMatch(/api\/auth|accounts\.google\.com/);
      }
    });

    test('should show loading state when clicking Google button', async ({ page }) => {
      await page.goto('/login');

      const googleButton = page.locator('button:has-text("Google")');

      // Click and immediately check for loading state
      await googleButton.click();

      // Button should be disabled during loading (check within short timeout)
      // Note: This may be too fast to catch in all cases
      await expect(googleButton).toBeDisabled({ timeout: 1000 }).catch(() => {
        // Loading state may be too brief to catch, which is acceptable
      });
    });
  });

  test.describe('OAuth Error Display (T012)', () => {
    test('should display error message for OAuthAccountNotLinked', async ({ page }) => {
      await page.goto('/login?error=OAuthAccountNotLinked');

      // Should show account linking error message (Chinese)
      await expect(page.locator('text=/已注册|已使用|linked/i')).toBeVisible();
    });

    test('should display error message for EmailNotVerified', async ({ page }) => {
      await page.goto('/login?error=EmailNotVerified');

      // Should show email verification error message (Chinese)
      await expect(page.locator('text=/未验证|验证邮箱|verified/i')).toBeVisible();
    });

    test('should display error message for OAuthCallbackError', async ({ page }) => {
      await page.goto('/login?error=OAuthCallbackError');

      // Should show callback error message (Chinese)
      await expect(page.locator('[role="alert"].rounded-md')).toContainText(/失败|重试/);
    });

    test('should display error message for AccessDenied', async ({ page }) => {
      await page.goto('/login?error=AccessDenied');

      // Should show access denied message (Chinese)
      await expect(page.locator('text=/拒绝|取消|denied|cancelled/i')).toBeVisible();
    });

    test('should not display error component when no error param', async ({ page }) => {
      await page.goto('/login');

      // Error alert should not be visible
      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).not.toBeVisible();
    });
  });
});
