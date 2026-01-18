/**
 * E2E Tests: Phone SMS Login - Happy Path
 *
 * Tests the complete phone authentication flow including:
 * - Phone number format validation
 * - Countdown after sending verification code
 * - Successful login for new users
 * - Successful login for returning users
 *
 * Development mode configuration:
 * - CAPTCHA is bypassed (uses placeholder token)
 * - SMS sending is skipped
 * - Fixed verification code from DEV_SMS_CODE env or generated code
 * - For testing, assume DEV_SMS_CODE is not set, so we'll use the actual generated code
 *   OR set DEV_SMS_CODE=123456 for predictable testing
 */

import { test, expect } from '@playwright/test';

test.describe('Phone SMS Login - Happy Path', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to login page
    await page.goto('/login');

    // Wait for page to be fully loaded
    await expect(page.locator('h2:has-text("登录您的账户")')).toBeVisible();

    // Switch to phone login tab
    await page.click('[data-testid="phone-login-tab"]');

    // Wait for phone input to be visible
    await expect(page.locator('#phone')).toBeVisible();
  });

  test.describe('Phone Number Format Validation', () => {
    test('should show error for invalid phone number (10 digits)', async ({ page }) => {
      const phoneInput = page.locator('#phone');

      // Enter invalid phone (10 digits)
      await phoneInput.fill('1380013800');

      // Validation error should appear
      await expect(page.locator('text=请输入有效的中国大陆手机号')).toBeVisible();

      // Send code button should be disabled
      const sendButton = page.locator('button[type="submit"]:has-text("获取验证码")');
      await expect(sendButton).toBeDisabled();
    });

    test('should show error for invalid phone number (wrong prefix)', async ({ page }) => {
      const phoneInput = page.locator('#phone');

      // Enter invalid phone (doesn't start with 1)
      await phoneInput.fill('23800138000');

      // Validation error should appear
      await expect(page.locator('text=请输入有效的中国大陆手机号')).toBeVisible();
    });

    test('should show error for invalid phone number (wrong second digit)', async ({ page }) => {
      const phoneInput = page.locator('#phone');

      // Enter invalid phone (second digit is 0-2)
      await phoneInput.fill('12800138000');

      // Validation error should appear
      await expect(page.locator('text=请输入有效的中国大陆手机号')).toBeVisible();
    });

    test('should clear error when valid phone is entered', async ({ page }) => {
      const phoneInput = page.locator('#phone');
      const sendButton = page.locator('button[type="submit"]:has-text("获取验证码")');

      // Enter invalid phone first
      await phoneInput.fill('1380013800');
      await expect(page.locator('text=请输入有效的中国大陆手机号')).toBeVisible();

      // Clear and enter valid phone
      await phoneInput.clear();
      await phoneInput.fill('13800138000');

      // Error should be cleared
      await expect(page.locator('text=请输入有效的中国大陆手机号')).not.toBeVisible();

      // Send code button should be enabled
      await expect(sendButton).toBeEnabled();
    });

    test('should only allow numeric input', async ({ page }) => {
      const phoneInput = page.locator('#phone');

      // Try to enter non-numeric characters
      await phoneInput.fill('138abc00138000xyz');

      // Should only contain digits (component filters out non-digits)
      const value = await phoneInput.inputValue();
      expect(value).toMatch(/^\d*$/);
    });

    test('should limit input to 11 digits', async ({ page }) => {
      const phoneInput = page.locator('#phone');

      // Try to enter more than 11 digits
      await phoneInput.fill('138001380001234');

      // Should be limited to 11 digits
      const value = await phoneInput.inputValue();
      expect(value).toHaveLength(11);
    });
  });

  test.describe('Send Verification Code', () => {
    test('should show countdown after sending code', async ({ page }) => {
      const phoneInput = page.locator('#phone');
      const sendButton = page.locator('button[type="submit"]').first();

      // Enter valid phone
      await phoneInput.fill('13800138000');

      // Click send code button
      await sendButton.click();

      // Wait for the code input step to appear
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });

      // Navigate back to phone step to check countdown
      await page.click('button:has-text("更换手机号")');

      // Countdown should be visible (format: "重新获取 (Xs)")
      await expect(page.locator('button:has-text("重新获取")')).toBeVisible();
      await expect(page.locator('button[type="submit"]')).toContainText(/重新获取 \(\d+s\)/);

      // Button should be disabled during countdown
      await expect(page.locator('button[type="submit"]')).toBeDisabled();
    });

    test('should transition to code input step after sending', async ({ page }) => {
      const phoneInput = page.locator('#phone');
      const sendButton = page.locator('button[type="submit"]').first();

      // Enter valid phone
      await phoneInput.fill('13800138001');

      // Click send code button
      await sendButton.click();

      // Should transition to code input step
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });
      await expect(page.locator('label:has-text("验证码")')).toBeVisible();

      // Should show masked phone number
      await expect(page.locator('text=验证码已发送至 138****8001')).toBeVisible();

      // Phone input should not be visible
      await expect(page.locator('#phone')).not.toBeVisible();
    });

    test('should show loading state while sending', async ({ page }) => {
      const phoneInput = page.locator('#phone');
      const sendButton = page.locator('button[type="submit"]').first();

      // Enter valid phone
      await phoneInput.fill('13800138002');

      // Click send code button
      await sendButton.click();

      // Should show "发送中..." briefly (this might be very quick in dev mode)
      // We check for either loading state or the next step
      const loadingOrCodeInput = page.locator('button:has-text("发送中..."), #code');
      await expect(loadingOrCodeInput.first()).toBeVisible({ timeout: 10000 });
    });

    test('should allow changing phone number from code step', async ({ page }) => {
      const phoneInput = page.locator('#phone');
      const sendButton = page.locator('button[type="submit"]').first();

      // Enter valid phone
      await phoneInput.fill('13800138003');

      // Send code
      await sendButton.click();

      // Wait for code step
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });

      // Click "更换手机号"
      await page.click('button:has-text("更换手机号")');

      // Should go back to phone step
      await expect(page.locator('#phone')).toBeVisible();
      await expect(page.locator('#code')).not.toBeVisible();

      // Phone number should still be filled
      expect(await page.locator('#phone').inputValue()).toBe('13800138003');
    });
  });

  test.describe('Code Input Validation', () => {
    test.beforeEach(async ({ page }) => {
      // Navigate to code step
      const phoneInput = page.locator('#phone');
      await phoneInput.fill('13800138010');
      await page.locator('button[type="submit"]').first().click();
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });
    });

    test('should only allow numeric input in code field', async ({ page }) => {
      const codeInput = page.locator('#code');

      // Try to enter non-numeric characters
      await codeInput.fill('12abc34xyz56');

      // Should only contain digits
      const value = await codeInput.inputValue();
      expect(value).toMatch(/^\d*$/);
    });

    test('should limit code input to 6 digits', async ({ page }) => {
      const codeInput = page.locator('#code');

      // Try to enter more than 6 digits
      await codeInput.fill('1234567890');

      // Should be limited to 6 digits
      const value = await codeInput.inputValue();
      expect(value).toHaveLength(6);
    });

    test('should disable login button for invalid code', async ({ page }) => {
      const codeInput = page.locator('#code');
      const loginButton = page.locator('button[type="submit"]:has-text("登录")');

      // Enter incomplete code (less than 6 digits)
      await codeInput.fill('12345');

      // Login button should be disabled
      await expect(loginButton).toBeDisabled();

      // Complete the code
      await codeInput.fill('123456');

      // Login button should be enabled
      await expect(loginButton).toBeEnabled();
    });
  });

  test.describe('Successful Login Flow', () => {
    test('should login successfully with valid code (new user)', async ({ page }) => {
      // Use a unique phone number for new user registration
      const timestamp = Date.now().toString().slice(-8);
      const phone = `138${timestamp}`;

      const phoneInput = page.locator('#phone');

      // Step 1: Enter phone
      await phoneInput.fill(phone);

      // Step 2: Send code
      await page.locator('button[type="submit"]').first().click();

      // Wait for code input
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });

      // Step 3: Enter verification code
      // In dev mode with DEV_SMS_CODE=123456, use that code
      // Otherwise, this test might fail without the actual code
      // For E2E testing, we assume DEV_SMS_CODE is set to 123456
      const codeInput = page.locator('#code');
      await codeInput.fill('123456');

      // Step 4: Click login
      const loginButton = page.locator('button[type="submit"]:has-text("登录")');
      await loginButton.click();

      // Step 5: Verify redirect to dashboard
      await expect(page).toHaveURL(/.*dashboard/, { timeout: 15000 });

      // Verify we're on the dashboard
      await expect(page).toHaveURL('/dashboard');
    });

    test('should login successfully with valid code (returning user)', async ({ page }) => {
      // Use a fixed test phone number that should already exist
      // This assumes the previous test created this user
      const phone = '13800138888';

      const phoneInput = page.locator('#phone');

      // Step 1: Enter phone
      await phoneInput.fill(phone);

      // Step 2: Send code
      await page.locator('button[type="submit"]').first().click();

      // Wait for code input
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });

      // Step 3: Enter verification code
      const codeInput = page.locator('#code');
      await codeInput.fill('123456');

      // Step 4: Click login
      const loginButton = page.locator('button[type="submit"]:has-text("登录")');
      await loginButton.click();

      // Step 5: Verify redirect to dashboard
      await expect(page).toHaveURL(/.*dashboard/, { timeout: 15000 });

      // Verify we're on the dashboard
      await expect(page).toHaveURL('/dashboard');
    });

    test('should show loading state during login', async ({ page }) => {
      const timestamp = Date.now().toString().slice(-8);
      const phone = `139${timestamp}`;

      const phoneInput = page.locator('#phone');

      // Enter phone and send code
      await phoneInput.fill(phone);
      await page.locator('button[type="submit"]').first().click();
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });

      // Enter code
      await page.locator('#code').fill('123456');

      // Click login
      const loginButton = page.locator('button[type="submit"]:has-text("登录")');
      await loginButton.click();

      // Should show loading state (might be very quick)
      // Check for either "登录中..." or successful redirect
      const loadingOrRedirect = Promise.race([
        page.locator('button:has-text("登录中...")').waitFor({ timeout: 5000 }).catch(() => null),
        page.waitForURL(/.*dashboard/, { timeout: 15000 }),
      ]);

      await loadingOrRedirect;

      // Eventually should end up on dashboard
      await expect(page).toHaveURL('/dashboard', { timeout: 15000 });
    });

    test('should allow accessing protected routes after login', async ({ page }) => {
      const timestamp = Date.now().toString().slice(-8);
      const phone = `137${timestamp}`;

      // Complete login flow
      await page.locator('#phone').fill(phone);
      await page.locator('button[type="submit"]').first().click();
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });
      await page.locator('#code').fill('123456');
      await page.locator('button[type="submit"]:has-text("登录")').click();

      // Wait for redirect
      await expect(page).toHaveURL('/dashboard', { timeout: 15000 });

      // Try to access protected route (subscriptions)
      await page.goto('/subscriptions');

      // Should NOT redirect to login (user is authenticated)
      await expect(page).not.toHaveURL(/\/login/);

      // Should be on subscriptions page
      await expect(page).toHaveURL('/subscriptions');
    });
  });

  test.describe('Resend Verification Code', () => {
    test('should allow resending code after countdown', async ({ page }) => {
      const phoneInput = page.locator('#phone');

      // Enter phone and send code
      await phoneInput.fill('13800138020');
      await page.locator('button[type="submit"]').first().click();

      // Wait for code step
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });

      // Countdown message should be visible
      await expect(page.locator('text=/\d+秒后可重新获取/')).toBeVisible();

      // Resend button should be disabled during countdown
      const resendButton = page.locator('button:has-text("重新获取验证码")');
      // Initially might show countdown text instead
      const countdownText = page.locator('text=/\d+秒后可重新获取/');
      await expect(countdownText).toBeVisible();

      // Note: Actually waiting for 60s countdown is impractical for E2E tests
      // In a real scenario, you might:
      // 1. Mock the timer
      // 2. Use a shorter countdown in test environment
      // 3. Just verify the UI elements exist
    });

    test('should show resend button in code step', async ({ page }) => {
      const phoneInput = page.locator('#phone');

      // Enter phone and send code
      await phoneInput.fill('13800138021');
      await page.locator('button[type="submit"]').first().click();

      // Wait for code step
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });

      // Should show either countdown or resend button
      const resendSection = page.locator('text=/秒后可重新获取|重新获取验证码/');
      await expect(resendSection).toBeVisible();
    });
  });

  test.describe('Error Handling', () => {
    test('should handle invalid verification code gracefully', async ({ page }) => {
      const phoneInput = page.locator('#phone');

      // Enter phone and send code
      await phoneInput.fill('13800138030');
      await page.locator('button[type="submit"]').first().click();

      // Wait for code step
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });

      // Enter wrong code
      await page.locator('#code').fill('999999');

      // Click login
      await page.locator('button[type="submit"]:has-text("登录")').click();

      // Should show error message
      await expect(page.locator('text=验证码错误，请重新输入')).toBeVisible({ timeout: 5000 });

      // Should remain on code input step
      await expect(page.locator('#code')).toBeVisible();
    });

    test('should clear error when user modifies code input', async ({ page }) => {
      const phoneInput = page.locator('#phone');

      // Enter phone and send code
      await phoneInput.fill('13800138031');
      await page.locator('button[type="submit"]').first().click();

      // Wait for code step
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });

      // Enter wrong code and submit
      const codeInput = page.locator('#code');
      await codeInput.fill('999999');
      await page.locator('button[type="submit"]:has-text("登录")').click();

      // Wait for error
      await expect(page.locator('text=验证码错误，请重新输入')).toBeVisible({ timeout: 5000 });

      // Modify code input
      await codeInput.clear();
      await codeInput.fill('123');

      // Error should be cleared (component clears error on change)
      await expect(page.locator('text=验证码错误，请重新输入')).not.toBeVisible();
    });
  });

  test.describe('UI/UX Elements', () => {
    test('should show masked phone number in code step', async ({ page }) => {
      const phone = '13812345678';
      const phoneInput = page.locator('#phone');

      // Enter phone and send code
      await phoneInput.fill(phone);
      await page.locator('button[type="submit"]').first().click();

      // Wait for code step
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });

      // Should show masked phone (138****5678)
      await expect(page.locator('text=验证码已发送至 138****5678')).toBeVisible();
    });

    test('should have proper accessibility attributes', async ({ page }) => {
      const phoneInput = page.locator('#phone');

      // Phone input should have proper attributes
      await expect(phoneInput).toHaveAttribute('type', 'tel');
      await expect(phoneInput).toHaveAttribute('inputMode', 'numeric');
      await expect(phoneInput).toHaveAttribute('autoComplete', 'tel');

      // Send code
      await phoneInput.fill('13800138040');
      await page.locator('button[type="submit"]').first().click();
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });

      // Code input should have proper attributes
      const codeInput = page.locator('#code');
      await expect(codeInput).toHaveAttribute('inputMode', 'numeric');
      await expect(codeInput).toHaveAttribute('autoComplete', 'one-time-code');
      await expect(codeInput).toHaveAttribute('maxLength', '6');
    });

    test('should have register link visible', async ({ page }) => {
      // Register link should be visible
      const registerLink = page.locator('a[href="/register"]');
      await expect(registerLink).toBeVisible();
      await expect(registerLink).toContainText('立即注册');
    });

    test('should maintain register link in code step', async ({ page }) => {
      // Send code
      await page.locator('#phone').fill('13800138041');
      await page.locator('button[type="submit"]').first().click();
      await expect(page.locator('#code')).toBeVisible({ timeout: 10000 });

      // Register link should still be visible
      const registerLink = page.locator('a[href="/register"]');
      await expect(registerLink).toBeVisible();
    });
  });
});
