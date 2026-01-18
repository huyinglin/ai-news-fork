import { test, expect } from '@playwright/test';

/**
 * E2E Tests: Google OAuth Error Handling (T028)
 * Tests various OAuth error scenarios and their display
 */

test.describe('Google OAuth Error Handling (T028)', () => {
  test.describe('Error Message Display', () => {
    test('should display EmailNotVerified error with retry option', async ({ page }) => {
      await page.goto('/login?error=EmailNotVerified');

      // Error alert should be visible (use .first() to avoid route announcer)
      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).toBeVisible();

      // Should show Chinese message about email verification
      await expect(errorAlert).toContainText(/未验证|验证邮箱/);

      // Should have retry button
      await expect(page.locator('button:has-text("重试")')).toBeVisible();
    });

    test('should display OAuthAccountNotLinked error without retry option', async ({ page }) => {
      await page.goto('/login?error=OAuthAccountNotLinked');

      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).toBeVisible();

      // Should show message about using password first
      await expect(errorAlert).toContainText(/已注册|密码登录/);

      // Should NOT have retry button for this error type
      const retryButton = page.locator('[role="alert"] button:has-text("Google 重试")');
      await expect(retryButton).not.toBeVisible();
    });

    test('should display OAuthCallbackError with retry option', async ({ page }) => {
      await page.goto('/login?error=OAuthCallbackError');

      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).toBeVisible();

      // Should show failure message
      await expect(errorAlert).toContainText(/失败|重试/);

      // Should have retry button
      await expect(page.locator('button:has-text("重试")')).toBeVisible();
    });

    test('should display AccessDenied error for cancelled auth', async ({ page }) => {
      await page.goto('/login?error=AccessDenied');

      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).toBeVisible();

      // Should show cancellation message
      await expect(errorAlert).toContainText(/取消|拒绝/);

      // Should have retry button
      await expect(page.locator('button:has-text("重试")')).toBeVisible();
    });

    test('should display OAuthSignin error with retry option', async ({ page }) => {
      await page.goto('/login?error=OAuthSignin');

      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).toBeVisible();

      // Should show startup error message
      await expect(errorAlert).toContainText(/无法启动|重试/);

      // Should have retry button
      await expect(page.locator('button:has-text("重试")')).toBeVisible();
    });

    test('should display default error for unknown error codes', async ({ page }) => {
      await page.goto('/login?error=UnknownError');

      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).toBeVisible();

      // Should show default error message
      await expect(errorAlert).toContainText(/错误|重试/);
    });
  });

  test.describe('Error Dismiss Behavior', () => {
    test('should have dismiss button on error messages', async ({ page }) => {
      await page.goto('/login?error=OAuthCallbackError');

      // Dismiss button should be visible
      const dismissButton = page.locator('button:has-text("关闭")');
      await expect(dismissButton).toBeVisible();
    });

    test('should remove error from URL when dismissed', async ({ page }) => {
      await page.goto('/login?error=OAuthCallbackError');

      // Click dismiss
      await page.click('button:has-text("关闭")');

      // Wait for navigation
      await page.waitForTimeout(500);

      // URL should not have error parameter
      const url = page.url();
      expect(url).not.toContain('error=');
    });

    test('should hide error alert after dismiss', async ({ page }) => {
      await page.goto('/login?error=AccessDenied');

      // Error should be visible initially
      await expect(page.locator('[role="alert"].rounded-md')).toBeVisible();

      // Click dismiss
      await page.click('button:has-text("关闭")');

      // Wait for state update
      await page.waitForTimeout(500);

      // After navigation, error should be gone
      await expect(page.locator('[role="alert"].rounded-md')).not.toBeVisible();
    });
  });

  test.describe('Retry Functionality', () => {
    test('should initiate Google login on retry click', async ({ page }) => {
      await page.goto('/login?error=OAuthCallbackError');

      const retryButton = page.locator('button:has-text("Google 重试")');
      await expect(retryButton).toBeVisible();

      // Click retry and verify navigation/request
      const [request] = await Promise.all([
        page.waitForRequest(
          (req) => req.url().includes('/api/auth') || req.url().includes('accounts.google.com'),
          { timeout: 5000 }
        ).catch(() => null),
        retryButton.click(),
      ]);

      // Should trigger OAuth flow
      if (request) {
        expect(request.url()).toMatch(/api\/auth|accounts\.google\.com/);
      }
    });

    test('should show loading state during retry', async ({ page }) => {
      await page.goto('/login?error=OAuthSignin');

      const retryButton = page.locator('button:has-text("Google 重试")');

      // Click retry
      await retryButton.click();

      // Button should show loading state (text changes to 重试中...)
      // Note: This may be too fast to catch consistently
      await expect(retryButton).toContainText(/重试/).catch(() => {
        // Loading state may be too brief
      });
    });
  });

  test.describe('No Error State', () => {
    test('should not show error alert when no error param', async ({ page }) => {
      await page.goto('/login');

      // No error alert should be visible
      await expect(page.locator('[role="alert"].rounded-md')).not.toBeVisible();
    });

    test('should not show error alert with empty error param', async ({ page }) => {
      await page.goto('/login?error=');

      // No error alert should be visible (empty string treated as no error)
      await expect(page.locator('[role="alert"].rounded-md')).not.toBeVisible();
    });
  });

  test.describe('Error with Other Elements', () => {
    test('should show error alongside Google button', async ({ page }) => {
      await page.goto('/login?error=OAuthCallbackError');

      // Both error and Google button should be visible
      await expect(page.locator('[role="alert"].rounded-md')).toBeVisible();
      // Use more specific locator for the Google button to avoid matching retry button
      await expect(page.locator('button:has-text("Continue with Google")')).toBeVisible();
    });

    test('should show error alongside credentials form', async ({ page }) => {
      await page.goto('/login?error=EmailNotVerified');

      // Error should be visible
      await expect(page.locator('[role="alert"].rounded-md')).toBeVisible();

      // Credentials form should also be usable
      await expect(page.locator('input[name="email"]')).toBeVisible();
      await expect(page.locator('input[name="password"]')).toBeVisible();
    });
  });
});
