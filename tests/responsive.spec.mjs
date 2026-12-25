import { base, expect, languages, prefix, test } from './fixtures.mjs';

for (const lang of languages) {
  const home = new URL(prefix(lang), base);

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
