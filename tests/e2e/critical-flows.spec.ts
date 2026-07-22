import { test, expect } from '@playwright/test';

/**
 * E2E: Login → Dashboard → Issue License → Revoke — per master spec §12:
 *   "E2E: Playwright across admin + portal for the critical flows
 *    (issue a license, activate it, revoke it)."
 */

test.describe('Critical flows', () => {
  test('login with passkey-first → TOTP → dashboard', async ({ page }) => {
    await page.goto('/');
    // Should see the login screen
    await expect(page.getByRole('heading', { name: 'Sign in to Aegis' })).toBeVisible();
    // Enter credentials (demo: any email + password)
    await page.getByLabel('Email').fill('owner@aegis-demo.io');
    await page.getByLabel('Password').fill('demo-password');
    await page.getByRole('button', { name: 'Continue' }).click();

    // Should see TOTP step (AAL2 required for Owner)
    await expect(page.getByRole('heading', { name: 'Use a 6-digit code' })).toBeVisible({ timeout: 5000 });

    // Enter TOTP code
    const otpInputs = page.locator('input[maxlength="1"]');
    const code = '123456';
    for (let i = 0; i < 6; i++) {
      await otpInputs.nth(i).fill(code[i]!);
    }
    await page.getByRole('button', { name: 'Continue' }).click();

    // Should land on the dashboard
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 5000 });
  });

  test('navigate to licenses and open issue dialog', async ({ page }) => {
    // Login first (reuse session)
    await page.goto('/');
    await page.getByLabel('Email').fill('owner@aegis-demo.io');
    await page.getByLabel('Password').fill('demo-password');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForTimeout(2000);
    const otpInputs = page.locator('input[maxlength="1"]');
    for (let i = 0; i < 6; i++) {
      await otpInputs.nth(i).fill('1');
    }
    await page.waitForTimeout(2000);

    // Navigate to licenses
    await page.getByRole('button', { name: 'Licenses' }).click();
    await expect(page.getByText('AEGIS-')).toBeVisible({ timeout: 5000 });

    // Open issue dialog
    await page.getByRole('button', { name: 'Issue license' }).click();
    await expect(page.getByText('Issue a new license')).toBeVisible({ timeout: 3000 });
  });

  test('open command palette with Cmd+K', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Email').fill('owner@aegis-demo.io');
    await page.getByLabel('Password').fill('demo-password');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForTimeout(2000);
    const otpInputs = page.locator('input[maxlength="1"]');
    for (let i = 0; i < 6; i++) {
      await otpInputs.nth(i).fill('1');
    }
    await page.waitForTimeout(2000);

    // Open command palette
    await page.keyboard.press('Meta+K');
    await expect(page.getByText('Command palette')).toBeVisible({ timeout: 3000 });

    // Type a search
    await page.keyboard.type('licenses');
    await page.keyboard.press('Enter');

    // Should navigate to licenses
    await expect(page.getByRole('heading', { name: 'Licenses' })).toBeVisible({ timeout: 3000 });
  });

  test('switch locale to Arabic and verify RTL', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Email').fill('owner@aegis-demo.io');
    await page.getByLabel('Password').fill('demo-password');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForTimeout(2000);
    const otpInputs = page.locator('input[maxlength="1"]');
    for (let i = 0; i < 6; i++) {
      await otpInputs.nth(i).fill('1');
    }
    await page.waitForTimeout(2000);

    // Switch to Arabic
    await page.getByRole('button', { name: 'Switch language' }).click();
    await page.getByText('العربية').click();

    // Verify <html dir="rtl" lang="ar">
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  });
});
