import { base, expect, languages, pages, prefix, test } from './fixtures.mjs';

for (const lang of languages) {
  const home = new URL(prefix(lang), base);

  test(`${lang} mobile galleries pair photos across desktop rows and fill the last odd row`, async ({ page, prodSite }) => {
    await prodSite.attach(page);
    await page.setViewportSize({ width: 375, height: 812 });
    const episodes = pages.filter((p) => p.lang === lang && !p.data.draft && p.route.startsWith('recap/'));
    for (const { path } of episodes) {
      await page.goto(new URL(path, base).href);
      const galleries = page.locator('[data-cag-gallery]');
      await expect(galleries.first()).toBeVisible();
      for (const gallery of await galleries.all()) {
        const { frame, photos } = await gallery.evaluate((el) => ({
          frame: el.getBoundingClientRect().toJSON(),
          photos: Array.from(el.querySelectorAll('img'), (img) => img.getBoundingClientRect().toJSON()),
        }));
        expect(photos.length, path).toBeGreaterThan(0);
        for (let i = 0; i < photos.length; i += 2) {
          const [left, right] = photos.slice(i, i + 2);
          const row = `${path} photo ${i + 1}`;
          expect(left.left, row).toBeCloseTo(frame.left, 0);
          expect((right ?? left).right, row).toBeCloseTo(frame.right, 0);
          if (right) {
            expect(right.top, row).toBeCloseTo(left.top, 0);
            expect(right.left, row).toBeGreaterThanOrEqual(left.right);
          }
        }
      }
    }
  });

  test(`${lang} mobile episode covers sit beside their titles and above their summaries`, async ({ page, prodSite }) => {
    await prodSite.attach(page);
    await page.goto(new URL('recap/', home).href);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 600]) {
      await page.setViewportSize({ width, height: 812 });
      const entries = await page.locator('.cag-episode-row').evaluateAll((rows) => rows.map((row) => ({
        path: row.pathname,
        heading: row.querySelector('.cag-lane').getBoundingClientRect().toJSON(),
        cover: row.querySelector('img').getBoundingClientRect().toJSON(),
        summary: row.querySelector('p').getBoundingClientRect().toJSON(),
      })));
      expect(entries.length).toBeGreaterThan(0);
      for (const { path, heading, cover, summary } of entries) {
        const label = `${path} at ${width}px`;
        expect(cover.left, label).toBeCloseTo(heading.right, 0);
        expect(cover.top, label).toBeCloseTo(heading.top, 0);
        expect(cover.bottom, label).toBeCloseTo(heading.bottom, 0);
        expect(summary.top, label).toBeGreaterThan(cover.bottom);
      }
    }
  });

  test(`${lang} header and title follow the theme while the GG badge stays red`, async ({ page, prodSite }) => {
    await prodSite.attach(page);
    await page.goto(home.href);
    const black = 'rgb(0, 0, 0)';
    const white = 'rgb(255, 255, 255)';
    const red = 'rgb(170, 0, 0)';

    async function checkColours(ink, { footerInk = white, panel = red, glyph = white } = {}) {
      const text = page.locator('.cag-nav a, .cag-a11y-toolbar > .cag-control, header .cag-logo-tagline, .cag-title');
      const colours = await text.evaluateAll((items) => [...new Set(items.map((item) => getComputedStyle(item).color))]);
      expect(colours).toEqual([ink]);
      for (const [region, colour] of [['header', ink], ['footer', footerInk]]) {
        const logo = page.locator(`${region} .cag-logo`);
        await expect(logo.locator('path').first()).toHaveCSS('fill', colour);
        await expect(logo.locator('.text-logo-panel')).toHaveCSS('fill', panel);
        const letters = await logo.locator('.text-logo-glyph').evaluateAll((paths) => paths.map((p) => getComputedStyle(p).fill));
        expect(letters).toEqual([glyph, glyph]);
      }
    }

    await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' });
    await checkColours(black, { footerInk: black, panel: black });
    await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
    await checkColours(white, { panel: white, glyph: black });
    await page.emulateMedia({ forcedColors: 'none', colorScheme: 'dark' });
    await checkColours(white);
    await page.locator('#cag-theme-toggle').click();
    await checkColours(black);
    await page.locator('#cag-contrast-toggle').click();
    await checkColours(white);
    await page.locator('#cag-contrast-toggle').click();
    await page.goto(new URL('404.html', home).href);
    await checkColours(white);
  });

  test(`${lang} enlarged text fits the hero, game rows and recap teasers`, async ({ page, prodSite }) => {
    await prodSite.attach(page);
    await page.goto(home.href);
    await page.locator('#cag-text-size-toggle').click();
    await page.locator('button[data-text-size="lg"]').click();
    await page.keyboard.press('Escape');

    for (const [route, selector] of [
      ['', '.cag-intro, .cag-actions'],
      ['program/', '.cag-game-desc, .cag-game-aside'],
      ['recap/', '.cag-episode-teaser'],
    ]) {
      if (route) await page.goto(new URL(route, home).href);
      await expect(page.locator('html')).toHaveAttribute('data-text-size', 'lg');
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 896, 960, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        const overflow = await page.locator(selector).evaluateAll((blocks) => {
          // A neighbouring image or store link can cover text without scrolling the page.
          if (!blocks.length) throw new Error('Missing layout under test');
          return [document.documentElement, ...blocks]
            .filter((block) => block.scrollWidth > block.clientWidth + 1)
            .map((block) => block.className || block.tagName);
        });
        expect.soft(overflow, `${page.url()} at ${width}px`).toEqual([]);
      }
    }
  });
}
