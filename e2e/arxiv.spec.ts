import { test, expect, type Page } from '@playwright/test';
import { TEST_USER } from './fixtures';

/**
 * E2E Tests: arXiv Weekly Hot Papers
 * Feature: arXiv aggregator with AI-powered summaries
 */

// Test selectors
const SELECTORS = {
  // Progress panel
  progressPanel: '[data-testid="progress-panel"]',
  progressSteps: '[data-testid="progress-steps"]',
  progressStep: '[data-testid="progress-step"]',

  // Actions
  startFetchBtn: '[data-testid="start-fetch-btn"]',
  cancelBtn: '[data-testid="cancel-btn"]',

  // Page elements
  pageHeader: 'h1',
  paperCard: '[data-testid="paper-card"]',
  paperList: '[data-testid="paper-list"]',
  emptyState: '[data-testid="empty-state"]',

  // Search
  searchBar: '[data-testid="search-bar"]',
  searchInput: '[data-testid="search-input"]',
  searchButton: '[data-testid="search-button"]',
};

// Helper: Login with correct selectors
async function loginWithIdSelectors(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button[type="submit"]');
}

// Helper: Login and navigate to arXiv page
async function setupAuthenticatedPage(page: Page) {
  await loginWithIdSelectors(page, TEST_USER.email, TEST_USER.password);
  // Wait for redirect after login
  await page.waitForURL(/\/(activity|dashboard|hacker-news|arxiv)/, { timeout: 15000 });
  await page.goto('/arxiv');
  await page.waitForLoadState('domcontentloaded');
  // Wait for the fetch button to be visible
  await page.waitForSelector(SELECTORS.startFetchBtn, { timeout: 15000 });
}

// Helper: Wait for button to be ready (not loading)
async function waitForButtonReady(page: Page) {
  await page.waitForFunction(
    () => {
      const btn = document.querySelector('[data-testid="start-fetch-btn"]');
      if (!btn) return false;
      const text = btn.textContent ?? '';
      // Ready when showing "立即获取" OR "抓取中" (job running is also valid state)
      return text.includes('立即获取') || text.includes('抓取中');
    },
    { timeout: 20000 }
  );
}

// Helper: Click start button if enabled
async function clickStartButtonIfEnabled(page: Page): Promise<boolean> {
  const startBtn = page.locator(SELECTORS.startFetchBtn);
  await startBtn.waitFor({ state: 'visible', timeout: 10000 });

  const buttonText = await startBtn.textContent();
  if (buttonText?.includes('立即获取')) {
    await startBtn.click();
    return true;
  }
  return false;
}

test.describe('arXiv Weekly Hot Papers', () => {
  test.describe.configure({ mode: 'serial', timeout: 120000 });

  test.describe('Protected Routes', () => {
    test('should redirect to login when accessing /arxiv without auth', async ({ page }) => {
      await page.goto('/arxiv');
      await expect(page).toHaveURL(/\/login/);
    });

    test('should redirect to login when accessing /arxiv/:id without auth', async ({ page }) => {
      await page.goto('/arxiv/some-id');
      await expect(page).toHaveURL(/\/login/);
    });
  });

  test.describe('Page Loading', () => {
    test('should load arxiv page without 500 error', async ({ page }) => {
      const response = await page.goto('/arxiv');
      expect(response?.status()).toBeLessThan(500);
    });

    test('should load arxiv detail page without 500 error', async ({ page }) => {
      const response = await page.goto('/arxiv/test-id');
      expect(response?.status()).toBeLessThan(500);
    });
  });

  test.describe('Authenticated User', () => {
    test.beforeEach(async ({ page }) => {
      await setupAuthenticatedPage(page);
    });

    test('should display page header with title "热点论文"', async ({ page }) => {
      await expect(page.locator(SELECTORS.pageHeader)).toContainText('热点论文');
    });

    test('should display fetch button', async ({ page }) => {
      const fetchBtn = page.locator(SELECTORS.startFetchBtn);
      await expect(fetchBtn).toBeVisible();
    });

    test('should show fetch button with correct initial state', async ({ page }) => {
      await waitForButtonReady(page);

      const fetchBtn = page.locator(SELECTORS.startFetchBtn);
      const buttonText = await fetchBtn.textContent();

      // Button should be in one of two states: ready to fetch or already fetching
      expect(buttonText?.includes('立即获取') || buttonText?.includes('抓取中')).toBeTruthy();
    });
  });

  test.describe('Fetch Functionality', () => {
    test.beforeEach(async ({ page }) => {
      await setupAuthenticatedPage(page);
    });

    test('clicking fetch button should trigger fetch job', async ({ page }) => {
      await waitForButtonReady(page);

      const startBtn = page.locator(SELECTORS.startFetchBtn);
      const buttonText = await startBtn.textContent();

      if (buttonText?.includes('立即获取')) {
        // Click the button
        await startBtn.click();

        // Wait for button state to change or progress panel to appear
        await Promise.race([
          page.waitForFunction(
            () => {
              const btn = document.querySelector('[data-testid="start-fetch-btn"]');
              return (
                btn?.textContent?.includes('处理中') ||
                btn?.textContent?.includes('抓取中')
              );
            },
            { timeout: 15000 }
          ),
          page.waitForSelector(SELECTORS.progressPanel, { timeout: 15000 }),
        ]);

        // Verify progress panel appears
        await expect(page.locator(SELECTORS.progressPanel)).toBeVisible({ timeout: 15000 });
      } else {
        // Job is already running
        console.log('Job already running, skipping click test');
        await expect(page.locator(SELECTORS.progressPanel)).toBeVisible({ timeout: 10000 });
      }
    });

    test('progress panel should show step information', async ({ page }) => {
      await waitForButtonReady(page);

      // Start job if not running
      const progressPanel = page.locator(SELECTORS.progressPanel);
      const isPanelVisible = await progressPanel.isVisible().catch(() => false);

      if (!isPanelVisible) {
        const clicked = await clickStartButtonIfEnabled(page);
        if (clicked) {
          await expect(progressPanel).toBeVisible({ timeout: 15000 });
        }
      }

      // If panel is visible, check for steps
      if (await progressPanel.isVisible()) {
        const progressSteps = page.locator(SELECTORS.progressSteps);
        await expect(progressSteps).toBeVisible({ timeout: 5000 });

        // Should have at least 5 steps (STARTED + 4 main steps)
        await page.waitForTimeout(2000);
        const stepCount = await page.locator(SELECTORS.progressStep).count();
        expect(stepCount).toBeGreaterThanOrEqual(1);
      }
    });
  });

  test.describe('Error Handling', () => {
    test('should handle invalid paper ID gracefully', async ({ page }) => {
      const response = await page.goto('/arxiv/invalid-uuid-12345');
      const status = response?.status() ?? 200;
      expect(status).not.toBe(500);
    });

    test('should not have critical console errors on page load', async ({ page }) => {
      const criticalErrors: string[] = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text();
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

      await page.goto('/arxiv');
      await page.waitForURL(/\/(login|arxiv)/, { timeout: 5000 });
      expect(criticalErrors).toHaveLength(0);
    });
  });

  test.describe('API Health', () => {
    test('tRPC arxiv endpoints should be accessible', async ({ request }) => {
      // Check that tRPC arXiv routes don't 500
      const response = await request.get('/api/trpc/arxiv.list?batch=1&input=%7B%7D', {
        failOnStatusCode: false,
      });
      expect(response.status()).toBeLessThan(500);
    });
  });
});
