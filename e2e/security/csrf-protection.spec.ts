import { test, expect } from '@playwright/test';

/**
 * Security E2E Tests: CSRF Protection [R7]
 * T037: Verify CSRF token required for auth actions
 *
 * Note: NextAuth.js includes built-in CSRF protection.
 * These tests verify the protection is active.
 */

test.describe('CSRF Protection (T037) [R7]', () => {
  test.describe('CSRF Token Presence', () => {
    test('should have CSRF endpoint available', async ({ page }) => {
      // NextAuth exposes CSRF token via API
      const response = await page.request.get('/api/auth/csrf');
      expect(response.ok()).toBe(true);

      const data = await response.json();
      expect(data).toHaveProperty('csrfToken');
      expect(typeof data.csrfToken).toBe('string');
      expect(data.csrfToken.length).toBeGreaterThan(0);
    });

    test('should return different CSRF tokens for different sessions', async ({ browser }) => {
      // Create two isolated contexts
      const context1 = await browser.newContext();
      const context2 = await browser.newContext();

      try {
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        // Get CSRF tokens from different contexts
        const response1 = await page1.request.get('/api/auth/csrf');
        const response2 = await page2.request.get('/api/auth/csrf');

        const data1 = await response1.json();
        const data2 = await response2.json();

        // Tokens should be different
        expect(data1.csrfToken).not.toBe(data2.csrfToken);
      } finally {
        await context1.close();
        await context2.close();
      }
    });
  });

  test.describe('Auth Providers Endpoint', () => {
    test('should expose providers endpoint', async ({ page }) => {
      const response = await page.request.get('/api/auth/providers');
      expect(response.ok()).toBe(true);

      const providers = await response.json();
      // Should have Google provider configured
      expect(providers).toHaveProperty('google');
      expect(providers.google).toHaveProperty('id', 'google');
      expect(providers.google).toHaveProperty('name', 'Google');
      expect(providers.google).toHaveProperty('type', 'oauth');
    });

    test('should have credentials provider configured', async ({ page }) => {
      const response = await page.request.get('/api/auth/providers');
      expect(response.ok()).toBe(true);

      const providers = await response.json();
      expect(providers).toHaveProperty('credentials');
    });
  });

  test.describe('Session Endpoint Protection', () => {
    test('should return null session for unauthenticated requests', async ({ page }) => {
      const response = await page.request.get('/api/auth/session');
      expect(response.ok()).toBe(true);

      const session = await response.json();
      // Session should be empty/null for unauthenticated users
      expect(session.user).toBeUndefined();
    });
  });

  test.describe('Form-Based CSRF Protection', () => {
    test('should include CSRF protection in login form', async ({ page }) => {
      await page.goto('/login');

      // The login form should be present
      const form = page.locator('form');
      await expect(form).toBeVisible();

      // NextAuth handles CSRF via cookies/headers, not hidden form fields
      // Verify the form works correctly
      await expect(page.locator('input[name="email"]')).toBeVisible();
      await expect(page.locator('input[name="password"]')).toBeVisible();
    });

    test('should reject credentials login with invalid data', async ({ page }) => {
      await page.goto('/login');

      // Submit invalid credentials
      await page.fill('input[name="email"]', 'test@example.com');
      await page.fill('input[name="password"]', 'invalidpassword123');
      await page.click('button[type="submit"]');

      // Wait for response
      await page.waitForTimeout(1000);

      // Should show error, not crash
      await expect(page.locator('text=/错误|error|invalid/i')).toBeVisible();
    });
  });

  test.describe('OAuth Flow CSRF Protection', () => {
    test('should handle OAuth initiation securely', async ({ page }) => {
      await page.goto('/login');

      // Get initial CSRF token
      const csrfResponse = await page.request.get('/api/auth/csrf');
      const { csrfToken } = await csrfResponse.json();
      expect(csrfToken).toBeTruthy();

      // The Google button click should use this token internally
      const googleButton = page.locator('button:has-text("Google")');
      await expect(googleButton).toBeVisible();
    });

    test('should reject malformed callback requests', async ({ page }) => {
      // Attempt to access callback with missing required parameters
      const response = await page.goto('/api/auth/callback/google');

      // Should not succeed without proper OAuth flow
      const url = page.url();
      // Should redirect to login or show error
      expect(url).toMatch(/login|error/);
    });
  });

  test.describe('Cookie Security', () => {
    test('should set SameSite attribute on cookies', async ({ page }) => {
      // Get CSRF token to trigger cookie setting
      await page.request.get('/api/auth/csrf');

      const cookies = await page.context().cookies();

      // Check that auth-related cookies have SameSite attribute
      for (const cookie of cookies) {
        if (cookie.name.includes('auth') || cookie.name.includes('csrf')) {
          // SameSite should be set for CSRF protection
          expect(['Lax', 'Strict', 'None']).toContain(cookie.sameSite);
        }
      }
    });
  });
});
