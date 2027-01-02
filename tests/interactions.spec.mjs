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

    const sizeToggle = page.locator('#cag-text-size-toggle');
    const middleSize = page.locator('button[data-text-size="md"]');
    await sizeToggle.click();
    const toggleBox = await sizeToggle.boundingBox();
    const midBox = await middleSize.boundingBox();
    expect(Math.abs(midBox.x + midBox.width / 2 - (toggleBox.x + toggleBox.width / 2))).toBeLessThanOrEqual(2);
    expect(midBox.y).toBeGreaterThan(toggleBox.y + toggleBox.height);

    await page.locator('button[data-text-size="lg"]').click();
    const toggleBoxLg = await sizeToggle.boundingBox();
    const midBoxLg = await middleSize.boundingBox();
    expect(Math.abs(midBoxLg.x + midBoxLg.width / 2 - (toggleBoxLg.x + toggleBoxLg.width / 2))).toBeLessThanOrEqual(2);
    await page.keyboard.press('Escape');

    const contrast = page.locator('#cag-contrast-toggle');
    await contrast.click();
    const langSwitchStyle = await page.locator('#cag-language-switch').evaluate((el) => {
      const style = getComputedStyle(el);
      return { borderTopWidth: style.borderTopWidth, borderTopStyle: style.borderTopStyle, textDecorationLine: style.textDecorationLine };
    });
    expect(langSwitchStyle).toEqual({ borderTopWidth: '1px', borderTopStyle: 'solid', textDecorationLine: 'none' });

    await page.locator('#cag-language-switch').click();

    const other = languages.find((code) => lang !== code);
    const otherHome = new URL(prefix(other), base);
    await expect(page).toHaveURL(otherHome.href);
    await expect(html).toHaveAttribute('data-theme', 'contrast');
    await expect(html).toHaveAttribute('data-text-size', 'lg');
    await expect(contrast).toHaveAttribute('aria-pressed', 'true');
    await auditAccessibility(page);

    await page.goto(new URL('program/', otherHome).href);
    await auditAccessibility(page);

    await contrast.click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await auditAccessibility(page);

    const coverWidth = await page
      .locator('.cag-game-row:not(.cag-game-row--spotlight) img')
      .first()
      .evaluate((img) => img.getBoundingClientRect().width);
    expect(coverWidth).toBeGreaterThanOrEqual(150);

    const spotlightWidth = await page
      .locator('.cag-game-row--spotlight img')
      .first()
      .evaluate((img) => img.getBoundingClientRect().width);
    expect(spotlightWidth).toBeGreaterThanOrEqual(230);

    await theme.click();
    await expect(html).not.toHaveAttribute('data-color-scheme');
  });

  test(`${lang} 320px mobile header preserves logo width alongside controls and flat nav`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(home.href);
    for (const selector of [
      '#cag-contrast-toggle',
      '#cag-theme-toggle',
      '#cag-text-size-toggle',
      '#cag-language-switch',
      '#cag-site-menu',
    ]) {
      await expect(page.locator(selector)).toBeVisible();
    }
    const logoBox = await page.locator('#cag-logo-svg').boundingBox();
    expect(logoBox.width).toBeGreaterThanOrEqual(148);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await page.locator('#cag-text-size-toggle').click();
    const menuBox = await page.locator('#cag-text-size-menu').boundingBox();
    expect(menuBox.x).toBeGreaterThanOrEqual(0);
    expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(320);
    await auditAccessibility(page);
  });

  test(`${lang} the entire homepage Care row is one keyboard-accessible link`, async ({ page }) => {
    await page.goto(home.href);
    const care = new URL(prefix(lang), 'https://care.ctrl-alt-gg.hu/').href;
    const row = page.locator('.cag-care-band');
    await expect(row).toHaveRole('link');
    await expect(row).toHaveAttribute('href', care);
    await expect(row).toHaveAccessibleName(/Care/);
    await expect(row.locator('a, button')).toHaveCount(0);

    // Intercept navigations in the current tab or a new one without leaving the homepage.
    const target = config.params.cag.site.external_link_new_tab ? page.context() : page;
    await target.route(care, (route) => route.fulfill({ status: 204 }));
    for (const activate of [
      () => row.locator('h2').click(),
      () => row.locator('p').click(),
      () => row.click({ position: { x: 5, y: 5 } }),
      () => row.press('Enter'),
    ]) {
      // Chrome silently drops a repeat navigation to the same URL if it comes within milliseconds.
      await page.goto(home.href);
      await Promise.all([page.context().waitForEvent('request', (request) => request.url() === care), activate()]);
    }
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
    // Waits for the load event too, so all photos are in the DOM and the gallery script has run.
    await page.waitForURL(new URL(episodes[0].path, base).href);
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
