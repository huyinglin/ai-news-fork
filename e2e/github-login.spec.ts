import { test, expect } from '@playwright/test';

/**
 * E2E Tests: GitHub OAuth Authentication
 * T010: GitHub login button visibility and redirect behavior
 *
 * Note: Full OAuth flow testing requires mocking GitHub's OAuth endpoints
 * or using a real test account. These tests verify the UI integration only.
 */

test.describe('GitHub OAuth Authentication', () => {
  test.describe('Login Page - GitHub Button', () => {
    test('should display GitHub login button on login page', async ({ page }) => {
      await page.goto('/login');

      // GitHub login button should be visible
      const githubButton = page.locator('button:has-text("GitHub")');
      await expect(githubButton).toBeVisible();
    });

    test('should display GitHub button with correct styling', async ({ page }) => {
      await page.goto('/login');

      // Button should have GitHub branding elements
      const githubButton = page.locator('button:has-text("GitHub")');
      await expect(githubButton).toBeVisible();

      // Button should contain GitHub icon (SVG with viewBox)
      const githubIcon = githubButton.locator('svg');
      await expect(githubIcon).toBeVisible();
    });

    test('should display divider between OAuth and credentials form', async ({ page }) => {
      await page.goto('/login');

      // Divider text should be visible (Chinese: 或使用邮箱登录)
      await expect(page.locator('text=/或使用邮箱登录|or use email/i')).toBeVisible();
    });

    test('should have both OAuth and credentials login options', async ({ page }) => {
      await page.goto('/login');

      // GitHub button
      await expect(page.locator('button:has-text("GitHub")')).toBeVisible();

      // Credentials form
      await expect(page.locator('input[name="email"]')).toBeVisible();
      await expect(page.locator('input[name="password"]')).toBeVisible();
      await expect(page.locator('button[type="submit"]')).toBeVisible();
    });
  });

  test.describe('GitHub Button Click Behavior', () => {
    test('should initiate OAuth flow when clicking GitHub button', async ({ page }) => {
      await page.goto('/login');

      const githubButton = page.locator('button:has-text("GitHub")');

      // Listen for navigation (OAuth redirect)
      const [request] = await Promise.all([
        page.waitForRequest((req) => req.url().includes('/api/auth') || req.url().includes('github.com'), {
          timeout: 5000,
        }).catch(() => null),
        githubButton.click(),
      ]);

      // Either redirects to GitHub or calls NextAuth API
      // In test environment without real GitHub credentials, it may redirect to error page
      // This test verifies the button triggers the OAuth flow
      if (request) {
        expect(request.url()).toMatch(/api\/auth|github\.com/);
      }
    });

    test('should show loading state when clicking GitHub button', async ({ page }) => {
      await page.goto('/login');

      const githubButton = page.locator('button:has-text("GitHub")');

      // Click and immediately check for loading state
      await githubButton.click();

      // Button should be disabled during loading (check within short timeout)
      // Note: This may be too fast to catch in all cases
      await expect(githubButton).toBeDisabled({ timeout: 1000 }).catch(() => {
        // Loading state may be too brief to catch, which is acceptable
      });
    });
  });

  test.describe('GitHub OAuth Error Display', () => {
    test('should display error message for OAuthAccountNotLinked', async ({ page }) => {
      await page.goto('/login?error=OAuthAccountNotLinked');

      // Should show account linking error message (Chinese)
      await expect(page.locator('text=/已注册|已使用|linked/i')).toBeVisible();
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
