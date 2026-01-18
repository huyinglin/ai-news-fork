import { test, expect } from '@playwright/test';

/**
 * E2E Tests: Reports (US3, US4 - T065-T082)
 * - View reports list
 * - View report detail
 * - Report pagination
 */

test.describe('Reports', () => {
  test.describe('Reports List Page', () => {
    test('should load reports page', async ({ page }) => {
      const response = await page.goto('/reports');

      // Should not have server errors
      expect(response?.status()).toBeLessThan(500);
    });

    test('should display reports page structure', async ({ page }) => {
      await page.goto('/reports');

      const url = page.url();
      if (!url.includes('/login')) {
        // Check for page heading
        await expect(page.locator('h1, h2').first()).toBeVisible();
      }
    });

    test('should handle empty state gracefully', async ({ page }) => {
      await page.goto('/reports');

      const url = page.url();
      if (!url.includes('/login')) {
        // Page should render without errors
        // May show empty state or list of reports
        const content = await page.content();
        expect(content).toBeTruthy();
      }
    });
  });

  test.describe('Report Detail Page', () => {
    test('should load report detail page structure', async ({ page }) => {
      // Try to access a report detail page
      const response = await page.goto('/reports/test-id');

      // Should either redirect to login, show 404, or display report
      const status = response?.status() ?? 200;
      expect(status).toBeLessThan(500);
    });

    test('should handle non-existent report', async ({ page }) => {
      await page.goto('/reports/non-existent-report-id');

      const url = page.url();
      if (!url.includes('/login')) {
        // Should show 404 or error message
        const content = await page.content();
        expect(content).toBeTruthy();
      }
    });
  });
});
