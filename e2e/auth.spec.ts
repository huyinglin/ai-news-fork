import { test, expect } from '@playwright/test';

/**
 * E2E Tests: Authentication (US1 - T009-T013)
 * - User registration
 * - User login
 * - User logout
 * - Protected routes
 */

test.describe('Authentication', () => {
  test.describe('Registration', () => {
    test('should display registration form', async ({ page }) => {
      await page.goto('/register');

      // Registration form has email, password, confirmPassword fields
      await expect(page.locator('input[name="email"]')).toBeVisible();
      await expect(page.locator('input[name="password"]')).toBeVisible();
      await expect(page.locator('input[name="confirmPassword"]')).toBeVisible();
      await expect(page.locator('button[type="submit"]')).toBeVisible();
    });

    test('should show validation error for password mismatch', async ({ page }) => {
      await page.goto('/register');

      await page.fill('input[name="email"]', 'test@example.com');
      await page.fill('input[name="password"]', 'TestPass123');
      await page.fill('input[name="confirmPassword"]', 'DifferentPass123');
      await page.click('button[type="submit"]');

      // Should show password mismatch error (Chinese: 两次输入的密码不一致)
      await expect(page.locator('text=/密码不一致|password/i')).toBeVisible({ timeout: 3000 });
    });

    test('should show validation error for weak password', async ({ page }) => {
      await page.goto('/register');

      await page.fill('input[name="email"]', 'test@example.com');
      await page.fill('input[name="password"]', 'short');
      await page.fill('input[name="confirmPassword"]', 'short');
      await page.click('button[type="submit"]');

      // Should show password length error (Chinese: 密码至少需要8个字符)
      await expect(page.locator('text=/8|字符|character/i')).toBeVisible({ timeout: 3000 });
    });

    test('should navigate to login page', async ({ page }) => {
      await page.goto('/register');

      // Find and click login link
      await page.click('a[href="/login"]');

      await expect(page).toHaveURL('/login');
    });
  });

  test.describe('Login', () => {
    test('should display login form', async ({ page }) => {
      await page.goto('/login');

      await expect(page.locator('input[name="email"]')).toBeVisible();
      await expect(page.locator('input[name="password"]')).toBeVisible();
      await expect(page.locator('button[type="submit"]')).toBeVisible();
    });

    test('should show error for invalid credentials', async ({ page }) => {
      await page.goto('/login');

      await page.fill('input[name="email"]', 'invalid@example.com');
      await page.fill('input[name="password"]', 'wrongpassword123');
      await page.click('button[type="submit"]');

      // Should show error message (Chinese: 邮箱或密码错误)
      await expect(page.locator('text=/错误|error|invalid/i')).toBeVisible({ timeout: 5000 });
    });

    test('should navigate to register page', async ({ page }) => {
      await page.goto('/login');

      // Find and click register link
      await page.click('a[href="/register"]');

      await expect(page).toHaveURL('/register');
    });
  });

  test.describe('Protected Routes', () => {
    test('should redirect to login when accessing dashboard without auth', async ({ page }) => {
      await page.goto('/dashboard');

      // Should redirect to login
      await expect(page).toHaveURL(/\/login/);
    });

    test('should redirect to login when accessing subscriptions without auth', async ({ page }) => {
      await page.goto('/subscriptions');

      // Should redirect to login
      await expect(page).toHaveURL(/\/login/);
    });

    test('should redirect to login when accessing reports without auth', async ({ page }) => {
      await page.goto('/reports');

      // Should redirect to login
      await expect(page).toHaveURL(/\/login/);
    });

    test('should redirect to login when accessing settings without auth', async ({ page }) => {
      await page.goto('/settings');

      // Should redirect to login
      await expect(page).toHaveURL(/\/login/);
    });
  });
});
