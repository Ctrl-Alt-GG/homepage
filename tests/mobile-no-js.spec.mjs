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

  test(`${lang} mobile nav, grouped games and full-size gallery links work without JS`, async ({ page }) => {
    await page.goto(home.href);
    const nav = page.locator('#cag-site-menu');
    await expect(nav).toBeVisible();
    const navPaths = await nav.locator('a').evaluateAll((items) => items.map((a) => a.pathname));
    expect(navPaths).toEqual(menu);

    await nav.locator(`a[href="${home.pathname}program/"]`).tap();
    await expect(page).toHaveURL(new URL('program/', home).href);

    await expect(page.locator('main input, main select')).toHaveCount(0);
    const lists = page.locator('.cag-game-cards');
    await expect(lists).toHaveCount(2);
    for (const [index, group] of ['free', 'paid'].entries()) {
      const expected = Object.values(games)
        .filter((game) => game.group === group)
        .sort((a, b) => a.order - b.order)
        .map((game) => game.name);
      await expect(lists.nth(index).locator('.cag-game-name:visible')).toHaveText(expected);
    }

    await page.goto(new URL('recap/', home).href);
    await page.locator('.cag-episode-cover').first().tap();
    await expect(page).toHaveURL(new URL(episodes[0].path, base).href);
    const photo = page.locator('.cag-gallery-link').first();
    const full = new URL(await photo.getAttribute('href'), home);
    await photo.tap();
    await expect(page).toHaveURL(full.href);
    await expect(page.locator('img')).toBeVisible();
  });
}
