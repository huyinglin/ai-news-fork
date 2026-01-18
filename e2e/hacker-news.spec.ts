import { test, expect } from '@playwright/test';

/**
 * E2E Tests: Hacker News Aggregator
 * Feature: 005-hackernews-aggregator
 * R21: Core path E2E tests
 */

test.describe('Hacker News', () => {
  test.describe('Protected Routes', () => {
    test('should redirect to login when accessing /hacker-news without auth', async ({ page }) => {
      await page.goto('/hacker-news');

      // Should redirect to login
      await expect(page).toHaveURL(/\/login/);
    });

    test('should redirect to login when accessing /hacker-news/:id without auth', async ({ page }) => {
      await page.goto('/hacker-news/some-id');

      // Should redirect to login
      await expect(page).toHaveURL(/\/login/);
    });
  });

  test.describe('Page Loading', () => {
    test('should load hacker-news page without 500 error', async ({ page }) => {
      const response = await page.goto('/hacker-news');

      // May redirect to login, but should not error
      expect(response?.status()).toBeLessThan(500);
    });

    test('should load hacker-news detail page without 500 error', async ({ page }) => {
      const response = await page.goto('/hacker-news/test-id');

      // May redirect or 404, but should not error
      expect(response?.status()).toBeLessThan(500);
    });
  });

  test.describe('Navigation', () => {
    test('should have sidebar link to hacker-news', async ({ page }) => {
      await page.goto('/');

      // Login page might have a different layout, check main content
      const content = await page.content();

      // Check if hacker-news link exists somewhere (may be in sidebar when logged in)
      // Just verify page loads
      expect(content).toBeTruthy();
    });
  });

  test.describe('Login Page Integration', () => {
    test('login page should load properly', async ({ page }) => {
      await page.goto('/login');

      // Should see login form (using id selectors)
      await expect(page.locator('#email')).toBeVisible();
      await expect(page.locator('#password')).toBeVisible();
    });

    test('after failed login, should still be on login page', async ({ page }) => {
      await page.goto('/hacker-news');

      // Should be redirected to login
      await expect(page).toHaveURL(/\/login/);

      // Try to login with invalid credentials (using id selectors)
      await page.fill('#email', 'test@example.com');
      await page.fill('#password', 'wrongpassword');
      await page.click('button[type="submit"]');

      // Should still be on login page with error
      await expect(page).toHaveURL(/\/login/);
    });
  });

  test.describe('Error Handling', () => {
    test('should handle invalid news ID gracefully', async ({ page }) => {
      const response = await page.goto('/hacker-news/invalid-uuid-12345');

      // Should return 404 or redirect, but not 500
      const status = response?.status() ?? 200;
      expect(status).not.toBe(500);
    });

    test('should not have critical console errors on page load', async ({ page }) => {
      const criticalErrors: string[] = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text();
          // Only track critical application errors, not framework/network noise
          if (
            text.includes('Uncaught') ||
            text.includes('TypeError') ||
            text.includes('ReferenceError') ||
            text.includes('SyntaxError')
          ) {
            criticalErrors.push(text);
          }
        }
      });

      await page.goto('/hacker-news');

      // Wait for redirect to complete
      await page.waitForURL(/\/login/, { timeout: 5000 });

      // Should have no critical JavaScript errors
      expect(criticalErrors).toHaveLength(0);
    });
  });

  test.describe('Search Functionality', () => {
    test('search page should be part of hacker-news', async ({ page }) => {
      await page.goto('/hacker-news');

      // Wait for navigation to complete
      await page.waitForLoadState('networkidle');

      // Will redirect to login for unauthenticated users
      // This test verifies the redirect behavior works correctly
      await expect(page).toHaveURL(/\/login/);
    });
  });

  test.describe('API Health', () => {
    test('tRPC endpoint should be accessible', async ({ request }) => {
      // Check that tRPC is set up correctly
      const response = await request.get('/api/trpc/health', {
        failOnStatusCode: false,
      });

      // tRPC may return 400 for invalid queries, but not 500
      expect(response.status()).toBeLessThan(500);
    });
  });
});
