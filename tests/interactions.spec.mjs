import {
  activePhoto,
  auditAccessibility,
  base,
  config,
  expect,
  languages,
  pages,
  prefix,
  test,
} from './fixtures.mjs';

test.beforeEach(async ({ page, prodSite }) => {
  await prodSite.attach(page);
});

for (const lang of languages) {
  const home = new URL(prefix(lang), base);
  const local = pages.filter((entry) => entry.lang === lang && !entry.data.draft);
  const menu = local
    .filter(({ route }) => !route.includes('/'))
    .sort((a, b) => a.data.weight - b.data.weight)
    .map(({ path }) => path);
  const episodes = local
    .filter(({ route }) => route.startsWith('recap/'))
    .sort((a, b) => String(b.data.eventDate).localeCompare(String(a.data.eventDate)));
  const paths = (links) => links.evaluateAll((items) => items.map((item) => item.pathname));

  test(`${lang} navigation, language switch and persisted appearance preferences`, async ({ page }) => {
    await page.goto(home.href);
    expect(await paths(page.locator('#cag-site-menu a'))).toEqual(menu);
    await expect(page.locator('#cag-site-menu')).toBeVisible();
    await expect(page.locator('#cag-countdown-bar')).toHaveCount(config.params.cag.countdown.enabled ? 1 : 0);

    const html = page.locator('html');
    const theme = page.locator('#cag-theme-toggle');
    await theme.click();
    await expect(html).toHaveAttribute('data-theme', 'light');
    await theme.click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await auditAccessibility(page);

    await page.locator('#cag-text-size-toggle').click();
    await page.locator('button[data-text-size="lg"]').click();
    await page.keyboard.press('Escape');

    const contrast = page.locator('#cag-contrast-toggle');
    await contrast.click();
    await page.locator('#cag-language-switch').click();

    const other = languages.find((code) => lang !== code);
    await expect(page).toHaveURL(new URL(prefix(other), base).href);
    await expect(html).toHaveAttribute('data-theme', 'contrast');
    await expect(html).toHaveAttribute('data-text-size', 'lg');
    await expect(contrast).toHaveAttribute('aria-pressed', 'true');
    await auditAccessibility(page);

    await contrast.click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await theme.click();
    await expect(html).not.toHaveAttribute('data-color-scheme');
  });

  test(`${lang} organiser contact reveals a focused mailto link on activation`, async ({ page }) => {
    await page.goto(new URL('aboutus/', home).href);
    const link = page.locator('a[href^="mailto:"]');
    await expect(link).toHaveCount(0);
    await page.locator('[data-cag-email]').click();
    await expect(link).toBeFocused();
    expect(await link.getAttribute('href')).toBe('mailto:' + (await link.innerText()));
  });

  test(`${lang} newest recap first, keyboard lightbox navigation and focus return`, async ({ page }) => {
    await page.goto(new URL('recap/', home).href);
    const links = page.locator('.cag-episodes a');
    expect(await paths(links)).toEqual(episodes.map(({ path }) => path));
    const listedCount = await links.first().locator('time + span').innerText();

    await links.first().click();
    const photos = page.locator('[data-cag-gallery] a[data-pswp-width]');
    const count = await photos.count();
    expect(count).toBeGreaterThan(1);
    expect(Number.parseInt(listedCount, 10)).toBe(count);

    await photos.first().focus();
    await page.keyboard.press('Enter');
    const viewer = page.getByRole('dialog');
    await expect(viewer).toBeVisible();
    await expect(viewer).toHaveAccessibleName(/.+/);
    await expect(viewer.locator('.pswp__button--zoom')).toBeVisible();
    await activePhoto(page);

    await page.keyboard.press('ArrowRight');
    await expect(viewer.getByRole('status')).toContainText(`2 / ${count}`);
    await activePhoto(page);

    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
    await expect(photos.first()).toBeFocused();
  });
}
