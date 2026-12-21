import { base, expect, games, languages, pages, prefix, test } from './fixtures.mjs';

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

  test(`${lang} mobile menu, CSS game filters and full-size gallery links work without JS`, async ({ page }) => {
    await page.goto(home.href);
    const mobile = page.locator('.cag-mobile-menu');
    await mobile.locator('summary').tap();
    const navPaths = await mobile.locator('nav a').evaluateAll((items) => items.map((a) => a.pathname));
    expect(navPaths).toEqual(menu);

    await mobile.locator(`nav a[href="${home.pathname}program/"]`).tap();
    await expect(page).toHaveURL(new URL('program/', home).href);

    const entries = Object.entries(games).filter(([, game]) => game.group);
    const server = page.locator('input[name="lan-server"]');
    for (const lan of [false, true]) {
      await server.setChecked(lan);
      for (const price of ['free', 'paid', 'all']) {
        await page.locator(`input[name="price"][value="${price}"]`).check();
        const expected = entries
          .filter(([, game]) => (price === 'all' || game.group === price) && (!lan || game.lan_server === 'planned'))
          .map(([slug]) => slug)
          .sort();
        const visible = await page
          .locator('[data-game]:visible')
          .evaluateAll((items) => items.map((item) => item.dataset.game));
        expect(visible.sort()).toEqual(expected);
        await expect(page.locator('.cag-game-group:visible')).toHaveCount(price === 'all' ? 2 : 1);
      }
    }

    await page.goto(new URL(episodes[0].path, base).href);
    const photo = page.locator('.cag-gallery-link').first();
    const full = new URL(await photo.getAttribute('href'), home);
    await photo.tap();
    await expect(page).toHaveURL(full.href);
    await expect(page.locator('img')).toBeVisible();
  });
}
