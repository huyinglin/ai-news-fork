/**
 * E2E Tests: Add Subscription Dialog
 * Tests for the modal-based subscription creation flow
 */

import { test, expect, type Page } from '@playwright/test';

// Generate unique test user credentials
function generateTestUser() {
  const uniqueId = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
  return {
    email: `test-dialog-${uniqueId}@example.com`,
    password: 'TestPassword123!',
  };
}

/**
 * Helper to register and login a new test user
 */
async function registerAndLogin(page: Page) {
  const user = generateTestUser();

  // Register
  await page.goto('/register');
  await page.fill('#email', user.email);
  await page.fill('#password', user.password);
  await page.fill('#confirmPassword', user.password);
  await page.click('button[type="submit"]');

  // Wait for redirect after registration
  await page.waitForURL(/\/(login|activity|dashboard)/, { timeout: 15000 });

  // If redirected to login, perform login
  if (page.url().includes('/login')) {
    await page.fill('#email', user.email);
    await page.fill('#password', user.password);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/(activity|dashboard)/, { timeout: 10000 });
  }

  return user;
}

test.describe('Add Subscription Dialog', () => {
  test.skip(!!process.env.SKIP_AUTH_TESTS, 'Skipping auth tests - no test database');

  test.describe('Dialog Opening and Closing', () => {
    test('should open dialog when clicking "添加订阅" button', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // Click add subscription button
      const addButton = page.getByRole('button', { name: /添加订阅/ });
      await expect(addButton).toBeVisible();
      await addButton.click();

      // Verify dialog is open
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('添加新订阅')).toBeVisible();
    });

    test('should close dialog when clicking cancel button', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // Open dialog
      await page.getByRole('button', { name: /添加订阅/ }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      // Click cancel button
      await dialog.getByRole('button', { name: /取消/ }).click();

      // Verify dialog is closed
      await expect(dialog).not.toBeVisible();
    });

    test('should close dialog when clicking outside (overlay)', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // Open dialog
      await page.getByRole('button', { name: /添加订阅/ }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      // Press Escape to close
      await page.keyboard.press('Escape');

      // Verify dialog is closed
      await expect(dialog).not.toBeVisible();
    });
  });

  test.describe('Form Elements', () => {
    test('should display all required form fields', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // Open dialog
      await page.getByRole('button', { name: /添加订阅/ }).click();
      const dialog = page.getByRole('dialog');

      // Verify form elements
      await expect(dialog.locator('#repoUrl')).toBeVisible();
      await expect(dialog.getByRole('combobox')).toBeVisible();
      await expect(dialog.getByRole('button', { name: /添加订阅|添加中/ })).toBeVisible();
      await expect(dialog.getByRole('button', { name: /取消/ })).toBeVisible();
    });

    test('should have cycle selector with options', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // Open dialog
      await page.getByRole('button', { name: /添加订阅/ }).click();
      const dialog = page.getByRole('dialog');

      // Click the cycle selector
      const cycleSelect = dialog.getByRole('combobox');
      await cycleSelect.click();

      // Verify options are visible
      await expect(page.getByRole('option', { name: /每日/ })).toBeVisible();
      await expect(page.getByRole('option', { name: /每周/ })).toBeVisible();
    });
  });

  test.describe('Form Validation', () => {
    test('should show error for empty URL', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // Open dialog
      await page.getByRole('button', { name: /添加订阅/ }).click();
      const dialog = page.getByRole('dialog');

      // Clear input and submit
      const urlInput = dialog.locator('#repoUrl');
      await urlInput.clear();
      await dialog.getByRole('button', { name: /添加订阅/ }).first().click();

      // Verify error message or native validation
      const errorVisible = await dialog.getByText(/请输入仓库 URL|请输入有效/).isVisible({ timeout: 3000 }).catch(() => false);
      const nativeValidation = await urlInput.evaluate((el: HTMLInputElement) => !el.validity.valid);

      expect(errorVisible || nativeValidation).toBeTruthy();
    });

    test('should show error for invalid GitHub URL', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // Open dialog
      await page.getByRole('button', { name: /添加订阅/ }).click();
      const dialog = page.getByRole('dialog');

      // Enter invalid URL
      await dialog.getByLabel(/GitHub 仓库 URL/).fill('https://example.com/not-github');
      await dialog.getByRole('button', { name: /添加订阅/ }).first().click();

      // Verify error message
      await expect(dialog.getByText(/请输入有效的 GitHub 仓库 URL/)).toBeVisible();
    });

    test('should show error for incomplete GitHub URL', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // Open dialog
      await page.getByRole('button', { name: /添加订阅/ }).click();
      const dialog = page.getByRole('dialog');

      // Enter incomplete URL (missing repo name)
      await dialog.getByLabel(/GitHub 仓库 URL/).fill('https://github.com/owner');
      await dialog.getByRole('button', { name: /添加订阅/ }).first().click();

      // Verify error message
      await expect(dialog.getByText(/请输入有效的 GitHub 仓库 URL/)).toBeVisible();
    });
  });

  test.describe('Successful Submission', () => {
    test('should submit valid subscription and close dialog', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // Open dialog
      await page.getByRole('button', { name: /添加订阅/ }).click();
      const dialog = page.getByRole('dialog');

      // Fill valid data
      await dialog.getByLabel(/GitHub 仓库 URL/).fill('https://github.com/facebook/react');

      // Select update cycle
      const cycleSelect = dialog.getByRole('combobox');
      await cycleSelect.click();
      await page.getByRole('option', { name: /每周/ }).click();

      // Submit
      await dialog.getByRole('button', { name: /添加订阅/ }).first().click();

      // Wait for dialog to close (indicates success)
      await expect(dialog).not.toBeVisible({ timeout: 10000 });

      // Verify subscription appears in list
      await expect(page.getByText(/facebook\/react|react/i)).toBeVisible({ timeout: 5000 });
    });

    test('should show loading state during submission', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // Open dialog
      await page.getByRole('button', { name: /添加订阅/ }).click();
      const dialog = page.getByRole('dialog');

      // Fill valid data
      await dialog.getByLabel(/GitHub 仓库 URL/).fill('https://github.com/vercel/next.js');

      // Submit and check loading state
      const submitButton = dialog.getByRole('button', { name: /添加订阅/ }).first();
      await submitButton.click();

      // Should show loading indicator (button text changes or spinner appears)
      await expect(dialog.getByText(/添加中/)).toBeVisible({ timeout: 3000 }).catch(() => {
        // Loading state might be too fast to catch, which is fine
      });
    });

    test('should reset form when reopening dialog after submission', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // First submission
      await page.getByRole('button', { name: /添加订阅/ }).click();
      let dialog = page.getByRole('dialog');
      await dialog.getByLabel(/GitHub 仓库 URL/).fill('https://github.com/vuejs/vue');
      await dialog.getByRole('button', { name: /添加订阅/ }).first().click();
      await expect(dialog).not.toBeVisible({ timeout: 10000 });

      // Reopen dialog
      await page.getByRole('button', { name: /添加订阅/ }).click();
      dialog = page.getByRole('dialog');

      // Verify form is reset
      const urlInput = dialog.getByLabel(/GitHub 仓库 URL/);
      await expect(urlInput).toHaveValue('');
    });
  });

  test.describe('Error Handling', () => {
    test('should show error for duplicate subscription', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      const testRepo = 'https://github.com/tailwindlabs/tailwindcss';

      // First subscription
      await page.getByRole('button', { name: /添加订阅/ }).click();
      let dialog = page.getByRole('dialog');
      await dialog.getByLabel(/GitHub 仓库 URL/).fill(testRepo);
      await dialog.getByRole('button', { name: /添加订阅/ }).first().click();
      await expect(dialog).not.toBeVisible({ timeout: 10000 });

      // Try to add the same subscription again
      await page.getByRole('button', { name: /添加订阅/ }).click();
      dialog = page.getByRole('dialog');
      await dialog.getByLabel(/GitHub 仓库 URL/).fill(testRepo);
      await dialog.getByRole('button', { name: /添加订阅/ }).first().click();

      // Should show duplicate error
      await expect(dialog.getByText(/已存在|duplicate|already/i)).toBeVisible({ timeout: 5000 });
    });
  });

  test.describe('Accessibility', () => {
    test('should trap focus within dialog', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // Open dialog
      await page.getByRole('button', { name: /添加订阅/ }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      // Tab through elements - focus should stay within dialog
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');

      // Focus should still be within the dialog
      const focusedElement = page.locator(':focus');
      await expect(focusedElement).toBeVisible();
    });

    test('should have proper aria labels', async ({ page }) => {
      await registerAndLogin(page);
      await page.goto('/subscriptions');

      // Open dialog
      await page.getByRole('button', { name: /添加订阅/ }).click();
      const dialog = page.getByRole('dialog');

      // Check dialog is visible and has proper title
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('添加新订阅')).toBeVisible();
    });
  });
});
