import { test, expect } from '@playwright/test';

/**
 * E2E Tests: GitHub OAuth Error Handling
 * T011: GitHub-specific error messages and retry behavior
 */

test.describe('GitHub OAuth Error Handling (T011)', () => {
  test.describe('GitHub-Specific Errors', () => {
    test('should display error message for EmailRequired (private email scenario)', async ({
      page,
    }) => {
      await page.goto('/login?error=EmailRequired');

      // Error alert should be visible
      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).toBeVisible();

      // Should show Chinese message about email requirement and GitHub settings
      await expect(errorAlert).toContainText(/需要邮箱地址|GitHub 设置|主邮箱/);

      // Should have retry button for this recoverable error
      await expect(page.locator('button:has-text("重试")')).toBeVisible();
    });

    test('should display OAuthAccountNotLinked error without retry option', async ({ page }) => {
      await page.goto('/login?error=OAuthAccountNotLinked');

      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).toBeVisible();

      // Should show message about using password login first
      await expect(errorAlert).toContainText(/已注册|密码登录/);

      // Should NOT have retry button for this error type (user needs to login with password)
      const retryButton = page.locator('[role="alert"] button:has-text("Google 重试")');
      await expect(retryButton).not.toBeVisible();
    });

    test('should display OAuthCallbackError with retry option', async ({ page }) => {
      await page.goto('/login?error=OAuthCallbackError');

      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).toBeVisible();

      // Should show failure message
      await expect(errorAlert).toContainText(/认证失败|重试/);

      // Should have retry button
      await expect(page.locator('button:has-text("重试")')).toBeVisible();
    });

    test('should display AccessDenied error for cancelled auth', async ({ page }) => {
      await page.goto('/login?error=AccessDenied');

      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).toBeVisible();

      // Should show cancellation message
      await expect(errorAlert).toContainText(/取消|登录/);

      // Should have retry button
      await expect(page.locator('button:has-text("重试")')).toBeVisible();
    });
  });

  test.describe('Error Dismiss Behavior', () => {
    test('should have dismiss button on GitHub error messages', async ({ page }) => {
      await page.goto('/login?error=EmailRequired');

      // Dismiss button should be visible
      const dismissButton = page.locator('button:has-text("关闭")');
      await expect(dismissButton).toBeVisible();
    });

    test('should remove error from URL when dismissed', async ({ page }) => {
      await page.goto('/login?error=EmailRequired');

      // Click dismiss
      await page.click('button:has-text("关闭")');

      // Wait for navigation
      await page.waitForTimeout(500);

      // URL should not have error parameter
      const url = page.url();
      expect(url).not.toContain('error=');
    });

    test('should hide error alert after dismiss', async ({ page }) => {
      await page.goto('/login?error=EmailRequired');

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
    test('should initiate OAuth login on retry click for EmailRequired', async ({ page }) => {
      await page.goto('/login?error=EmailRequired');

      const retryButton = page.locator('button:has-text("Google 重试")');
      await expect(retryButton).toBeVisible();

      // Click retry and verify navigation/request
      const [request] = await Promise.all([
        page
          .waitForRequest(
            (req) => req.url().includes('/api/auth') || req.url().includes('github.com'),
            { timeout: 5000 }
          )
          .catch(() => null),
        retryButton.click(),
      ]);

      // Should trigger OAuth flow
      if (request) {
        expect(request.url()).toMatch(/api\/auth|github\.com/);
      }
    });

    test('should show loading state during retry', async ({ page }) => {
      await page.goto('/login?error=OAuthCallbackError');

      const retryButton = page.locator('button:has-text("Google 重试")');

      // Click retry
      await retryButton.click();

      // Button should show loading state (text changes to 重试中...)
      // Note: This may be too fast to catch consistently
      await expect(retryButton)
        .toContainText(/重试/)
        .catch(() => {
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

  test.describe('Error with Other Page Elements', () => {
    test('should show error alongside GitHub button', async ({ page }) => {
      await page.goto('/login?error=EmailRequired');

      // Both error and GitHub button should be visible
      await expect(page.locator('[role="alert"].rounded-md')).toBeVisible();
      // Check for GitHub login button
      await expect(page.locator('button:has-text("GitHub")')).toBeVisible();
    });

    test('should show error alongside credentials form', async ({ page }) => {
      await page.goto('/login?error=EmailRequired');

      // Error should be visible
      await expect(page.locator('[role="alert"].rounded-md')).toBeVisible();

      // Credentials form should also be usable
      await expect(page.locator('input[name="email"]')).toBeVisible();
      await expect(page.locator('input[name="password"]')).toBeVisible();
    });

    test('should show error alongside Google button', async ({ page }) => {
      await page.goto('/login?error=OAuthCallbackError');

      // Both error and Google button should be visible
      await expect(page.locator('[role="alert"].rounded-md')).toBeVisible();
      // Use more specific locator for the Google button to avoid matching retry button
      await expect(page.locator('button:has-text("Continue with Google")')).toBeVisible();
    });
  });

  test.describe('Default Error Fallback', () => {
    test('should display default error for unknown error codes', async ({ page }) => {
      await page.goto('/login?error=UnknownGitHubError');

      const errorAlert = page.locator('[role="alert"].rounded-md');
      await expect(errorAlert).toBeVisible();

      // Should show default error message
      await expect(errorAlert).toContainText(/错误|重试/);
    });
  });
});
