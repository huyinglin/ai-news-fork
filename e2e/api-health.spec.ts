import { test, expect } from '@playwright/test';

/**
 * E2E Tests: API Health & tRPC Endpoints
 * - tRPC endpoints are accessible
 * - API responses are valid
 */

test.describe('API Health', () => {
  test.describe('tRPC Endpoints', () => {
    test('tRPC endpoint is accessible', async ({ page }) => {
      // tRPC uses POST for mutations, GET for queries
      const response = await page.goto('/api/trpc');

      // tRPC root should respond (may be 404 or 200 depending on config)
      expect(response?.status()).toBeLessThan(500);
    });
  });

  test.describe('Auth Endpoints', () => {
    test('NextAuth endpoints are accessible', async ({ page }) => {
      const response = await page.goto('/api/auth/providers');

      // Should return provider list or redirect
      expect(response?.status()).toBeLessThan(500);
    });

    test('CSRF token endpoint works', async ({ page }) => {
      const response = await page.goto('/api/auth/csrf');

      expect(response?.status()).toBe(200);
    });
  });

  test.describe('Static Assets', () => {
    test('favicon is accessible', async ({ page }) => {
      const response = await page.goto('/favicon.ico');

      // May or may not exist, but should not error
      expect(response?.status()).toBeLessThan(500);
    });
  });
});
