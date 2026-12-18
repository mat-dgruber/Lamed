import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const ROUTE = '/abracos';

const BASES = Array.from({ length: 12 }, (_, i) => ({
  id: `tb-${i}`,
  name: `Base ${i + 1}`,
  church_or_district: 'Distrito Central',
  city: 'Curitiba',
  state_code: 'PR',
  country_code: 'BR',
  hugs_count: 40 - i,
}));

async function mockApi(page: Page): Promise<void> {
  await page.route('**/api/teen-bases/kpis', (r) =>
    r.fulfill({
      json: {
        total_hugs: 480,
        total_bases: 12,
        ufs_reached: 3,
        countries_reached: 2,
        uf_counts: { PR: 300, SP: 100, RJ: 80 },
        international_counts: { PT: 12 },
      },
    }),
  );
  await page.route('**/api/teen-bases/ranking**', (r) => r.fulfill({ json: BASES }));
}

test.describe('/abracos', () => {
  test.beforeEach(async ({ page }) => {
    await mockApi(page);
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
  });

  test('drawer: abre pelo CTA, Esc fecha e o foco volta ao CTA', async ({ page }) => {
    const cta = page.getByTestId('hero-request-cta').getByRole('button');
    await cta.click();
    const dialog = page.getByRole('dialog', { name: 'Pedir um Abraço' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(cta).toBeFocused();
  });

  test('drawer: enviar vazio foca o primeiro campo inválido', async ({ page }) => {
    await page.getByTestId('hero-request-cta').getByRole('button').click();
    await page.getByRole('button', { name: /Enviar Pedido de Abraço/ }).click();
    await expect(page.locator('#hug-base-name')).toBeFocused();
  });

  test('sem overflow horizontal e com layout lado a lado só em >= 1024px', async ({ page }) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);

    const map = await page.getByTestId('abracos-map-col').boundingBox();
    const ranking = await page.getByTestId('abracos-ranking-col').boundingBox();
    const width = page.viewportSize()!.width;
    if (width >= 1024) {
      expect(ranking!.x).toBeGreaterThan(map!.x + map!.width - 1);
    } else {
      expect(ranking!.y).toBeGreaterThanOrEqual(map!.y + map!.height - 1);
    }
  });

  test('alvos interativos têm >= 44px (exceto UFs do mapa, cobertas pelo select de UF)', async ({
    page,
  }) => {
    const small = await page.evaluate(() => {
      const nodes = document.querySelectorAll<HTMLElement>(
        'main button, main a[href], main input:not([type="hidden"]), main select',
      );
      return Array.from(nodes)
        .filter((n) => !n.closest('lmd-brazil-map') && !n.classList.contains('sr-only'))
        .map((n) => ({ n, r: n.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5))
        .map(
          ({ n, r }) => `${n.tagName}.${n.className.toString().slice(0, 40)} ${r.width}x${r.height}`,
        );
    });
    expect(small).toEqual([]);
  });

  test('prefers-reduced-motion desativa as transições do mapa', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const duration = await page
      .locator('lmd-brazil-map [data-uf="SP"]')
      .evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(['0s', '']).toContain(duration);
  });

  test('foco por teclado em >= lg não fica atrás da faixa sticky de filtros', async ({ page }) => {
    test.skip(page.viewportSize()!.width < 1024, 'sticky só em lg');
    const filters = page.getByTestId('abracos-filters');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const cta = page.getByTestId('ranking-request-cta').getByRole('button');
    await cta.focus();
    const f = await filters.boundingBox();
    const c = await cta.boundingBox();
    expect(c!.y).toBeGreaterThanOrEqual(f!.y + f!.height - 1);
  });
});

for (const theme of ['light', 'dark', 'high-contrast'] as const) {
  test(`axe sem violações WCAG 2.2 AA no tema ${theme} (página e drawer)`, async ({ page }) => {
    await mockApi(page);
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);

    const run = () =>
      new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();

    expect((await run()).violations).toEqual([]);

    await page.getByTestId('hero-request-cta').getByRole('button').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect((await run()).violations).toEqual([]);
  });
}
