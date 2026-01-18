import { test, expect } from '@playwright/test';

/**
 * E2E Test: Verify login with test account
 * Account: 123456@gmail.com / 123456
 */

test.describe('Login with Test Account', () => {
  test('should login successfully with test credentials', async ({ page }) => {
    // Go to login page
    await page.goto('/login');

    // Verify login form is displayed
    await expect(page.locator('input[name="email"]')).toBeVisible();
    await expect(page.locator('input[name="password"]')).toBeVisible();

    // Fill in test credentials
    await page.fill('input[name="email"]', '123456@gmail.com');
    await page.fill('input[name="password"]', 'Test123456');

    // Click login button
    await page.click('button[type="submit"]');

    // Wait for navigation to dashboard
    await page.waitForURL('/dashboard', { timeout: 10000 });

    // Verify we are on dashboard
    await expect(page).toHaveURL('/dashboard');

    console.log('✅ Login successful! Redirected to dashboard.');
  });

  test('should show user is authenticated after login', async ({ page }) => {
    // Go to login page
    await page.goto('/login');

    // Fill in test credentials
    await page.fill('input[name="email"]', '123456@gmail.com');
    await page.fill('input[name="password"]', 'Test123456');

    // Click login button
    await page.click('button[type="submit"]');

    // Wait for navigation
    await page.waitForURL('/dashboard', { timeout: 10000 });

    // Try to access protected routes
    await page.goto('/subscriptions');

    // Should NOT redirect to login (user is authenticated)
    await expect(page).not.toHaveURL(/\/login/);

    console.log('✅ User is authenticated and can access protected routes.');
  });
});
