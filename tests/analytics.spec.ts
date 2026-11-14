import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', (route) => route.fulfill({ body: '', contentType: 'application/javascript' }));
});

test('no Google tag before consent or after refusal and reload', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (/googletagmanager|google-analytics/.test(request.url())) requests.push(request.url());
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Povolit analytiku', exact: true })).toBeVisible();
  expect(requests).toEqual([]);
  await page.getByRole('button', { name: 'Odmítnout analytiku' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Povolit analytiku', exact: true })).toBeHidden();
  expect(requests).toEqual([]);
});

test('consent loads one tag, sanitizes URLs and records contact intent', async ({ page }) => {
  await page.goto('/?utm_source=facebook&utm_campaign=test_2026&email=private@example.com#private');
  await page.getByRole('button', { name: 'Povolit analytiku', exact: true }).click();
  await expect(page.locator('script[src*="googletagmanager.com"]')).toHaveCount(1);
  const queue = await page.evaluate(() => (window as any).dataLayer.map((item: any) => Array.from(item)));
  expect(queue.filter((item: any) => item[1] === 'page_view')).toHaveLength(0);
  const config = queue.find((item: any) => item[0] === 'config');
  expect(config[2].page_location).toBe('http://localhost:4321/?utm_source=facebook&utm_campaign=test_2026');
  expect(config[2].allow_google_signals).toBe(false);
  expect(config[2].send_page_view).toBe(true);
  await page.evaluate(() => {
    const link = document.querySelector<HTMLAnchorElement>('a[href^="tel:"]')!;
    link.addEventListener('click', (event) => event.preventDefault());
    link.click();
  });
  const contacts = await page.evaluate(() => (window as any).dataLayer.map((item: any) => Array.from(item)).filter((item: any) => item[1] === 'contact_click'));
  expect(contacts).toEqual([['event', 'contact_click', { contact_method: 'phone' }]]);
  await page.getByRole('button', { name: 'Nastavení analytiky' }).click();
  await page.getByRole('button', { name: 'Povolit analytiku', exact: true }).click();
  await expect(page.locator('script[src*="googletagmanager.com"]')).toHaveCount(1);
});

test('revocation deletes cookies and prevents loading after reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Povolit analytiku', exact: true }).click();
  await page.evaluate(() => { document.cookie = '_ga=test; Path=/'; });
  await page.getByRole('button', { name: 'Nastavení analytiky' }).click();
  await Promise.all([
    page.waitForEvent('load'),
    page.getByRole('button', { name: 'Odmítnout analytiku' }).click(),
  ]);
  await expect(page.locator('script[src*="googletagmanager.com"]')).toHaveCount(0);
  expect(await page.evaluate(() => document.cookie)).not.toContain('_ga=');
});

test('mobile banner fits viewport and can be operated by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  const banner = page.locator('[data-analytics-banner]');
  await expect(banner).toBeVisible();
  const box = await banner.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(375);
  await page.getByRole('button', { name: 'Nastavení analytiky' }).click();
  await expect(page.getByRole('button', { name: 'Odmítnout analytiku' })).toBeFocused();
  await page.screenshot({ path: '/tmp/brutech-analytics-banner-mobile.png' });
  await page.keyboard.press('Enter');
  await expect(banner).toBeHidden();
  await page.screenshot({ path: '/tmp/brutech-analytics-mobile.png' });
});

for (const status of [200, 500]) {
  test(`contact lead only on API success (${status})`, async ({ page }) => {
    await page.route('**/api/contact', (route) => route.fulfill({ status, json: status === 200 ? { ok: true } : { error: 'Testovací chyba' } }));
    await page.goto('/');
    await page.getByRole('button', { name: 'Povolit analytiku', exact: true }).click();
    const form = page.locator('#contact-form');
    await form.locator('[name="name"]').fill('Test měření');
    await form.locator('[name="email"]').fill('test@example.com');
    await form.locator('[name="message"]').fill('Testovací poptávka pro ověření měření kampaně.');
    await form.locator('[name="gdpr"]').check();
    await form.locator('button[type="submit"]').click();
    await expect(page.locator('#contact-status')).toContainText(status === 200 ? 'Děkujeme' : 'Testovací chyba');
    const leads = await page.evaluate(() => (window as any).dataLayer.map((item: any) => Array.from(item)).filter((item: any) => item[1] === 'generate_lead'));
    expect(leads).toEqual(status === 200 ? [['event', 'generate_lead', { form_name: 'contact' }]] : []);
    expect(JSON.stringify(leads)).not.toContain('test@example.com');
  });
}
