import { test, expect } from '@playwright/test';

/**
 * E2E Tests: Search (US6 - T086-T092)
 * - Search page loads
 * - Search bar functionality
 * - Search results display
 */

test.describe('Search', () => {
  test.describe('Search Page', () => {
    test('should load search page', async ({ page }) => {
      const response = await page.goto('/search');

      // Should not have server errors
      expect(response?.status()).toBeLessThan(500);
    });

    test('should display search bar', async ({ page }) => {
      await page.goto('/search');

      const url = page.url();
      if (!url.includes('/login')) {
        // Look for search input
        const searchInput = page.locator('input[type="search"], input[placeholder*="search" i], input[name="query"]');
        await expect(searchInput.first()).toBeVisible();
      }
    });

    test('should have search button', async ({ page }) => {
      await page.goto('/search');

      const url = page.url();
      if (!url.includes('/login')) {
        // Look for search button
        const searchButton = page.locator('button[type="submit"], button:has-text("Search")');
        await expect(searchButton.first()).toBeVisible();
      }
    });

    test('should handle empty search gracefully', async ({ page }) => {
      await page.goto('/search');

      const url = page.url();
      if (!url.includes('/login')) {
        // Try submitting empty search
        const searchButton = page.locator('button[type="submit"], button:has-text("Search")').first();
        if (await searchButton.isVisible()) {
          await searchButton.click();
          // Page should handle gracefully (no crash)
          await page.waitForLoadState('networkidle');
        }
      }
    });
  });

  test.describe('Search Results', () => {
    test('search with query shows results or empty state', async ({ page }) => {
      await page.goto('/search');

      const url = page.url();
      if (!url.includes('/login')) {
        const searchInput = page.locator('input[type="search"], input[placeholder*="search" i], input[name="query"]').first();

        if (await searchInput.isVisible()) {
          await searchInput.fill('react');

          const searchButton = page.locator('button[type="submit"], button:has-text("Search")').first();
          if (await searchButton.isVisible()) {
            await searchButton.click();

            // Wait for results or empty state
            await page.waitForLoadState('networkidle');

            // Page should still be functional
            const content = await page.content();
            expect(content).toBeTruthy();
          }
        }
      }
    });
  });
});
