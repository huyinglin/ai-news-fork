import { test, expect } from '@playwright/test';

/**
 * E2E Test: Check for console errors across all pages
 * Verifies Next.js 16 upgrade didn't introduce any runtime errors
 */

test.describe('Console Error Check', () => {
  const pagesToCheck = [
    { name: 'Homepage', url: '/' },
    { name: 'Login', url: '/login' },
    { name: 'Register', url: '/register' },
  ];

  const protectedPagesToCheck = [
    { name: 'Dashboard', url: '/dashboard' },
    { name: 'Subscriptions', url: '/subscriptions' },
    { name: 'Add Subscription', url: '/subscriptions/new' },
    { name: 'Reports', url: '/reports' },
    { name: 'Search', url: '/search' },
    { name: 'Settings', url: '/settings' },
    { name: 'Notifications', url: '/notifications' },
  ];

  for (const page of pagesToCheck) {
    test(`${page.name} page should have no console errors`, async ({ page: browserPage }) => {
      const errors: string[] = [];

      browserPage.on('console', (msg) => {
        if (msg.type() === 'error') {
          errors.push(`[${msg.type()}] ${msg.text()}`);
        }
      });

      browserPage.on('pageerror', (error) => {
        errors.push(`[pageerror] ${error.message}`);
      });

      await browserPage.goto(page.url);
      await browserPage.waitForLoadState('networkidle');

      // Wait a bit for any async errors
      await browserPage.waitForTimeout(1000);

      // Filter out known acceptable errors
      const criticalErrors = errors.filter(
        (e) =>
          !e.includes('favicon') &&
          !e.includes('404') &&
          !e.includes('Failed to load resource')
      );

      if (criticalErrors.length > 0) {
        console.log(`Console errors on ${page.name}:`, criticalErrors);
      }

      expect(criticalErrors).toHaveLength(0);
    });
  }

  test('Protected pages should work after login', async ({ page: browserPage }) => {
    const errors: string[] = [];

    browserPage.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`[${msg.type()}] ${msg.text()}`);
      }
    });

    browserPage.on('pageerror', (error) => {
      errors.push(`[pageerror] ${error.message}`);
    });

    // Login first
    await browserPage.goto('/login');
    await browserPage.fill('input[name="email"]', '123456@gmail.com');
    await browserPage.fill('input[name="password"]', 'Test123456');
    await browserPage.click('button[type="submit"]');
    await browserPage.waitForURL('/dashboard', { timeout: 10000 });

    // Check each protected page
    for (const page of protectedPagesToCheck) {
      await browserPage.goto(page.url);
      await browserPage.waitForLoadState('networkidle');
      await browserPage.waitForTimeout(500);
      console.log(`✓ Checked ${page.name}`);
    }

    // Filter out known acceptable errors
    const criticalErrors = errors.filter(
      (e) =>
        !e.includes('favicon') &&
        !e.includes('404') &&
        !e.includes('Failed to load resource')
    );

    if (criticalErrors.length > 0) {
      console.log('Console errors found:', criticalErrors);
    }

    expect(criticalErrors).toHaveLength(0);
  });
});
