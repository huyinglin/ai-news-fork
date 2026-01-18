import { test as base, expect } from '@playwright/test';

/**
 * Test Fixtures for GitHub Sentinel E2E Tests
 */

// Test user credentials
export const TEST_USER = {
  email: 'test@example.com',
  password: 'TestPassword123!',
  name: 'Test User',
};

// Extended test with common utilities
export const test = base.extend<{
  authenticatedPage: typeof base;
}>({
  authenticatedPage: async ({ page }, use) => {
    // Login before test
    await page.goto('/login');
    await page.fill('input[name="email"]', TEST_USER.email);
    await page.fill('input[name="password"]', TEST_USER.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('/dashboard');
    await use(base);
  },
});

export { expect };

// Helper functions
export async function waitForToast(page: typeof base['prototype']['page'], message?: string) {
  const toast = page.locator('[role="alert"]');
  await expect(toast).toBeVisible({ timeout: 5000 });
  if (message) {
    await expect(toast).toContainText(message);
  }
}

export async function login(page: typeof base['prototype']['page'], email?: string, password?: string) {
  await page.goto('/login');
  await page.fill('input[name="email"]', email ?? TEST_USER.email);
  await page.fill('input[name="password"]', password ?? TEST_USER.password);
  await page.click('button[type="submit"]');
}
