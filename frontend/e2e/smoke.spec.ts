import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PUBLIC_ROUTES = [
  '/',
  '/artigos',
  '/materiais-extras',
  '/videos',
  '/guia-de-estudos',
  '/abracos',
  '/sobre',
  '/apoie',
  '/contato',
  '/siga-nos',
  '/admin/login',
];

for (const route of PUBLIC_ROUTES) {
  test(`route ${route} renders without horizontal overflow or critical axe violations`, async ({
    page,
  }) => {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main#main-content, main')).toBeVisible();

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
