import { test, expect } from '@playwright/test';

/**
 * Detailed check for Next.js 16 upgrade verification
 */

test.describe('Detailed Upgrade Verification', () => {
  test('Full application flow with detailed logging', async ({ page }) => {
    const consoleMessages: { type: string; text: string; url: string }[] = [];
    const networkErrors: string[] = [];

    // Capture all console messages
    page.on('console', (msg) => {
      consoleMessages.push({
        type: msg.type(),
        text: msg.text(),
        url: page.url(),
      });
    });

    // Capture page errors
    page.on('pageerror', (error) => {
      consoleMessages.push({
        type: 'pageerror',
        text: error.message,
        url: page.url(),
      });
    });

    // Capture failed network requests
    page.on('requestfailed', (request) => {
      networkErrors.push(`${request.url()} - ${request.failure()?.errorText}`);
    });

    console.log('\n=== Starting Detailed Check ===\n');

    // 1. Check homepage
    console.log('1. Checking Homepage...');
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const homeTitle = await page.title();
    console.log(`   Title: ${homeTitle}`);

    // 2. Check login page
    console.log('2. Checking Login page...');
    await page.goto('/login');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('input[name="email"]')).toBeVisible();
    await expect(page.locator('input[name="password"]')).toBeVisible();
    console.log('   Form elements visible ✓');

    // 3. Perform login
    console.log('3. Performing login...');
    await page.fill('input[name="email"]', '123456@gmail.com');
    await page.fill('input[name="password"]', 'Test123456');
    await page.click('button[type="submit"]');
    await page.waitForURL('/dashboard', { timeout: 10000 });
    console.log('   Login successful ✓');

    // 4. Check dashboard
    console.log('4. Checking Dashboard...');
    await page.waitForLoadState('networkidle');
    const dashboardHeading = await page.locator('h1, h2').first().textContent();
    console.log(`   Heading: ${dashboardHeading}`);

    // 5. Check navigation works
    console.log('5. Checking Navigation...');

    // Check subscriptions
    await page.goto('/subscriptions');
    await page.waitForLoadState('networkidle');
    console.log('   /subscriptions ✓');

    // Check reports
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');
    console.log('   /reports ✓');

    // Check search
    await page.goto('/search');
    await page.waitForLoadState('networkidle');
    console.log('   /search ✓');

    // Check settings
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');
    console.log('   /settings ✓');

    // Check notifications
    await page.goto('/notifications');
    await page.waitForLoadState('networkidle');
    console.log('   /notifications ✓');

    // 6. Check add subscription form
    console.log('6. Checking Add Subscription form...');
    await page.goto('/subscriptions/new');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('input').first()).toBeVisible();
    console.log('   Form visible ✓');

    // Report results
    console.log('\n=== Results ===\n');

    // Filter and report errors
    const errors = consoleMessages.filter((m) => m.type === 'error' || m.type === 'pageerror');
    const warnings = consoleMessages.filter((m) => m.type === 'warning');

    console.log(`Console Errors: ${errors.length}`);
    errors.forEach((e) => console.log(`  - [${e.type}] ${e.text}`));

    console.log(`Console Warnings: ${warnings.length}`);
    warnings.slice(0, 5).forEach((w) => console.log(`  - ${w.text.substring(0, 100)}`));

    console.log(`Network Errors: ${networkErrors.length}`);
    networkErrors.forEach((e) => console.log(`  - ${e}`));

    // Assert no critical errors
    const criticalErrors = errors.filter(
      (e) => !e.text.includes('favicon') && !e.text.includes('404')
    );

    expect(criticalErrors).toHaveLength(0);
    console.log('\n=== All checks passed! ===\n');
  });
});
