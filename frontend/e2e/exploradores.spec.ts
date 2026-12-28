import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const EXPLORADORES_ROUTES = [
  '/exploradores',
  '/exploradores/videos',
  '/exploradores/guia-de-estudos',
  '/exploradores/materiais-extras',
  '/exploradores/artigos',
];

for (const route of EXPLORADORES_ROUTES) {
  test(`route ${route} renders with exploradores vertical, no overflow, no GA4, and no axe violations`, async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const gaRequests: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('googletagmanager.com/gtag') || url.includes('google-analytics.com/g/collect')) {
        gaRequests.push(url);
      }
    });

    const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
    expect(response?.status() ?? 500).toBeLessThan(400);

    await expect(page.locator('[data-vertical="exploradores"]')).toBeVisible();
    await expect(page.locator('main')).toBeVisible();
    expect(pageErrors).toEqual([]);
    expect(gaRequests).toEqual([]);

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    const axeResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();

    expect(axeResults.violations).toEqual([]);
  });
}

test('bidirectional navigation between Adolescentes and Exploradores disables GA4 before pushState', async ({
  page,
}) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-home-exploradores]')).toBeVisible();

  // Switcher in header navigates to /exploradores
  const switcherLink = page.locator('lmd-vertical-switcher a[href="/exploradores"]').first();
  await switcherLink.click();
  await page.waitForURL('**/exploradores');

  await expect(page.locator('[data-vertical="exploradores"]')).toBeVisible();
  const gaDisabled = await page.evaluate(() => Boolean((window as Record<string, unknown>)['ga-disable-G-6XRD5FCRNY']));
  expect(gaDisabled).toBe(true);

  // Navigate back to Adolescentes via switcher
  const backLink = page.locator('lmd-vertical-switcher a[href="/"]').first();
  await backLink.click();
  await page.waitForURL((url) => url.pathname === '/');
  await expect(page.locator('[data-vertical="exploradores"]')).toHaveCount(0);
});

test('Exploradores shell renders cleanly across light, dark, high-contrast and reduced-motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/exploradores', { waitUntil: 'domcontentloaded' });

  for (const theme of ['light', 'dark', 'high-contrast'] as const) {
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    await expect(page.locator('[data-vertical="exploradores"]')).toBeVisible();

    const axeResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();

    expect(axeResults.violations, `axe violations for theme ${theme}`).toEqual([]);
  }
});
