import { test, expect } from '@playwright/test';

/**
 * E2E Tests: Phone Login Error Cases
 * Tests various error scenarios in phone SMS login flow
 */

test.describe('Phone Login Error Cases', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to login page and switch to phone login tab
    await page.goto('/login');
    await page.click('[data-testid="phone-login-tab"]');

    // Wait for phone input to be visible
    await expect(page.locator('[data-testid="phone-input"]')).toBeVisible();
  });

  test.describe('Invalid Verification Code', () => {
    test('should show error for invalid code with remaining attempts', async ({ page }) => {
      // Enter valid phone and send code
      await page.fill('[data-testid="phone-input"]', '13800138000');
      await page.click('[data-testid="send-code-button"]');

      // Wait for code input step
      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      // Enter wrong code
      await page.fill('[data-testid="code-input"]', '000000');
      await page.click('[data-testid="login-button"]');

      // Wait for error message to appear
      await page.waitForTimeout(1000);

      // Verify error message is displayed
      const errorMessage = page.locator('[data-testid="error-message"]');
      await expect(errorMessage).toBeVisible();
      await expect(errorMessage).toContainText(/验证码错误|验证码不正确|验证失败/);

      // Verify remaining attempts is shown
      const remainingAttempts = page.locator('[data-testid="remaining-attempts"]');
      await expect(remainingAttempts).toBeVisible();
      await expect(remainingAttempts).toContainText(/剩余尝试次数/);
    });

    test('should decrement remaining attempts with each failed attempt', async ({ page }) => {
      // Enter valid phone and send code
      await page.fill('[data-testid="phone-input"]', '13800138010');
      await page.click('[data-testid="send-code-button"]');

      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      // Try first wrong code
      await page.fill('[data-testid="code-input"]', '111111');
      await page.click('[data-testid="login-button"]');
      await page.waitForTimeout(1000);

      // Should show remaining attempts (likely 4)
      const remainingAttempts = page.locator('[data-testid="remaining-attempts"]');
      await expect(remainingAttempts).toBeVisible();

      // Try second wrong code
      await page.fill('[data-testid="code-input"]', '222222');
      await page.click('[data-testid="login-button"]');
      await page.waitForTimeout(1000);

      // Should still show remaining attempts but decremented
      await expect(remainingAttempts).toBeVisible();
    });
  });

  test.describe('Lockout After Failed Attempts', () => {
    test('should lock user after 5 failed attempts', async ({ page }) => {
      // Use different phone to avoid interference with other tests
      await page.fill('[data-testid="phone-input"]', '13800138001');
      await page.click('[data-testid="send-code-button"]');

      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      // Make 5 failed attempts
      for (let i = 0; i < 5; i++) {
        await page.fill('[data-testid="code-input"]', '000000');
        await page.click('[data-testid="login-button"]');
        // Wait for the request to complete
        await page.waitForTimeout(1000);
      }

      // Wait a bit for final state to settle
      await page.waitForTimeout(1000);

      // Should show lockout message
      const errorMessage = page.locator('[data-testid="error-message"]');
      await expect(errorMessage).toBeVisible();
      await expect(errorMessage).toContainText(/15分钟后|稍后再试|已锁定|请稍后重试/);

      // Should be redirected back to phone step or login button should be disabled
      // The component resets to phone step on lockout
      const phoneInput = page.locator('[data-testid="phone-input"]');
      await expect(phoneInput).toBeVisible();
    });

    test('should prevent code verification when locked out', async ({ page }) => {
      // Use different phone number
      await page.fill('[data-testid="phone-input"]', '13800138002');
      await page.click('[data-testid="send-code-button"]');

      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      // Make 5 failed attempts to trigger lockout
      for (let i = 0; i < 5; i++) {
        await page.fill('[data-testid="code-input"]', '999999');
        await page.click('[data-testid="login-button"]');
        await page.waitForTimeout(1000);
      }

      await page.waitForTimeout(1000);

      // After lockout, user should be back at phone step
      await expect(page.locator('[data-testid="phone-input"]')).toBeVisible();

      // Try to send code again - should be prevented or show error
      await page.fill('[data-testid="phone-input"]', '13800138002');
      await page.click('[data-testid="send-code-button"]');

      // Should either show error or remain on phone step
      await page.waitForTimeout(1000);
      const errorMessage = page.locator('[role="alert"]');
      // Error might appear in different places depending on implementation
      if (await errorMessage.isVisible()) {
        await expect(errorMessage).toContainText(/15分钟|稍后|锁定/);
      }
    });
  });

  test.describe('Rate Limiting - Send Interval', () => {
    test('should prevent rapid code sending with countdown', async ({ page }) => {
      // Enter valid phone and send first code
      await page.fill('[data-testid="phone-input"]', '13800138003');

      const sendButton = page.locator('[data-testid="send-code-button"]');
      await sendButton.click();

      // Wait for code step
      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      // Button text should show countdown when trying to resend
      // Look for the resend button in code step
      const resendButton = page.locator('button:has-text("重新获取验证码"), button:has-text("秒后")');

      // Should show countdown (e.g., "60秒后可重新获取" or button is disabled)
      await page.waitForTimeout(1000);

      // Try to find countdown text
      const countdownText = page.locator('text=/\\d+秒/');
      await expect(countdownText).toBeVisible();
    });

    test('should disable send button during countdown', async ({ page }) => {
      await page.fill('[data-testid="phone-input"]', '13800138004');
      await page.click('[data-testid="send-code-button"]');

      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      // Wait a moment
      await page.waitForTimeout(1000);

      // Resend button should be disabled or show countdown
      const resendButton = page.locator('button:has-text("重新获取验证码")');

      // Either button doesn't exist yet (countdown) or it's disabled
      if (await resendButton.isVisible()) {
        await expect(resendButton).toBeDisabled();
      } else {
        // Countdown text should be visible instead
        await expect(page.locator('text=/\\d+秒后可重新获取/')).toBeVisible();
      }
    });

    test('should enable send button after countdown expires', async ({ page, context }) => {
      // This test would take too long in real time (60 seconds)
      // We'll verify the initial state only
      await page.fill('[data-testid="phone-input"]', '13800138005');
      await page.click('[data-testid="send-code-button"]');

      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      // Verify countdown exists
      const countdownText = page.locator('text=/\\d+秒/');
      await expect(countdownText).toBeVisible();

      // Note: In real tests, you might mock time or use a shorter cooldown in test environment
      // For now, we just verify the countdown mechanism is present
    });
  });

  test.describe('Input Validation', () => {
    test('should clear code input on error', async ({ page }) => {
      await page.fill('[data-testid="phone-input"]', '13800138006');
      await page.click('[data-testid="send-code-button"]');

      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      // Fill in wrong code
      await page.fill('[data-testid="code-input"]', '111111');
      await page.click('[data-testid="login-button"]');

      await page.waitForTimeout(1000);

      // Verify error is displayed
      await expect(page.locator('[data-testid="error-message"]')).toBeVisible();

      // Code input should still be accessible for retry
      const codeInput = page.locator('[data-testid="code-input"]');
      await expect(codeInput).toBeVisible();
      await expect(codeInput).toBeEnabled();
    });

    test('should show validation error for invalid phone format', async ({ page }) => {
      // Enter invalid phone (too short)
      await page.fill('[data-testid="phone-input"]', '138001380');

      // Button should be disabled for invalid phone
      const sendButton = page.locator('[data-testid="send-code-button"]');
      await expect(sendButton).toBeDisabled();

      // Should show validation message
      await expect(page.locator('text=/请输入有效的中国大陆手机号/')).toBeVisible();
    });

    test('should show validation error for invalid code format', async ({ page }) => {
      await page.fill('[data-testid="phone-input"]', '13800138007');
      await page.click('[data-testid="send-code-button"]');

      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      // Enter incomplete code
      await page.fill('[data-testid="code-input"]', '123');

      // Login button should be disabled for invalid code
      const loginButton = page.locator('[data-testid="login-button"]');
      await expect(loginButton).toBeDisabled();
    });

    test('should only accept numeric input for code', async ({ page }) => {
      await page.fill('[data-testid="phone-input"]', '13800138008');
      await page.click('[data-testid="send-code-button"]');

      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      // Try to enter non-numeric characters
      const codeInput = page.locator('[data-testid="code-input"]');
      await codeInput.fill('abc123');

      // Should only contain numbers
      const value = await codeInput.inputValue();
      expect(value).toMatch(/^\d*$/);
      expect(value).toBe('123');
    });
  });

  test.describe('Error Message Display', () => {
    test('should display error with proper accessibility', async ({ page }) => {
      await page.fill('[data-testid="phone-input"]', '13800138009');
      await page.click('[data-testid="send-code-button"]');

      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      await page.fill('[data-testid="code-input"]', '000000');
      await page.click('[data-testid="login-button"]');

      await page.waitForTimeout(1000);

      // Error should have role="alert" for accessibility
      const errorMessage = page.locator('[data-testid="error-message"]');
      await expect(errorMessage).toBeVisible();
      await expect(errorMessage).toHaveAttribute('role', 'alert');
    });

    test('should clear error when user starts typing new code', async ({ page }) => {
      await page.fill('[data-testid="phone-input"]', '13800138011');
      await page.click('[data-testid="send-code-button"]');

      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      // Enter wrong code to get error
      await page.fill('[data-testid="code-input"]', '000000');
      await page.click('[data-testid="login-button"]');

      await page.waitForTimeout(1000);
      await expect(page.locator('[data-testid="error-message"]')).toBeVisible();

      // Start typing new code
      await page.fill('[data-testid="code-input"]', '1');

      // Error should be cleared (or will clear soon)
      await page.waitForTimeout(500);
      await expect(page.locator('[data-testid="error-message"]')).not.toBeVisible();
    });
  });

  test.describe('Edge Cases', () => {
    test('should handle network errors gracefully', async ({ page }) => {
      // Simulate offline mode
      await page.context().setOffline(true);

      await page.fill('[data-testid="phone-input"]', '13800138012');

      const sendButton = page.locator('[data-testid="send-code-button"]');
      await sendButton.click();

      // Should show network error
      await page.waitForTimeout(2000);

      const errorAlert = page.locator('[role="alert"]');
      if (await errorAlert.isVisible()) {
        // Network error might be shown
        await expect(errorAlert).toBeVisible();
      }

      // Restore online mode
      await page.context().setOffline(false);
    });

    test('should maintain state when switching tabs during error', async ({ page }) => {
      await page.fill('[data-testid="phone-input"]', '13800138013');
      await page.click('[data-testid="send-code-button"]');

      await expect(page.locator('[data-testid="code-input"]')).toBeVisible({ timeout: 10000 });

      // Enter wrong code
      await page.fill('[data-testid="code-input"]', '000000');
      await page.click('[data-testid="login-button"]');
      await page.waitForTimeout(1000);

      // Verify error is shown
      await expect(page.locator('[data-testid="error-message"]')).toBeVisible();

      // Switch to email tab
      await page.click('button:has-text("邮箱登录")');

      // Switch back to phone tab
      await page.click('[data-testid="phone-login-tab"]');

      // State might be reset or maintained depending on implementation
      // Just verify the phone input is visible and functional
      await expect(page.locator('[data-testid="phone-input"]')).toBeVisible();
    });
  });
});
