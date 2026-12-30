import { expect, test } from '@playwright/test';

test('logout mengarah ke dev login dan berpindah user tanpa password', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Login cepat developer' })).toBeVisible();

  await page.getByRole('button', { name: 'Login cepat developer' }).click();
  await expect(page).toHaveURL(/\/dev-login$/);
  await expect(page.getByText('Login cepat developer', { exact: true }).first()).toBeVisible();

  // Pilih user pertama (Lead E2E) tanpa mengisi password.
  await page.getByRole('button', { name: /Lead E2E/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('button', { name: /Lead E2E/ }).first()).toBeVisible();

  // Logout dari menu header -> harus mendarat di /dev-login, bukan /login biasa.
  await page
    .getByRole('button', { name: /Lead E2E/ })
    .last()
    .click();
  await page.getByRole('menuitem', { name: 'Keluar' }).click();
  await expect(page).toHaveURL(/\/dev-login$/);
  await expect(page.getByText('Login cepat developer', { exact: true }).first()).toBeVisible();

  // Pindah ke user lain dan langsung masuk.
  await page.getByRole('button', { name: /Reviewer E2E/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('button', { name: /Reviewer E2E/ }).first()).toBeVisible();
});
