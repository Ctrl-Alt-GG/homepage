import { relative } from 'node:path';
import { base, expect, languages, pages, prefix, test } from './fixtures.mjs';

test('only home and recap pages publish RSS feeds, each with the localised episodes', async ({ page, prodSite }) => {
  await prodSite.attach(page);
  const feeds = [...prodSite.files]
    .filter((file) => file.endsWith('/index.xml'))
    .map((file) => '/' + relative(prodSite.root, file));
  const expected = languages.flatMap((lang) => [prefix(lang) + 'index.xml', prefix(lang) + 'recap/index.xml']);
  expect(feeds.sort()).toEqual(expected.sort());

  for (const lang of languages) {
    const episodes = pages
      .filter((entry) => entry.lang === lang && !entry.data.draft && entry.route.startsWith('recap/'))
      .map((entry) => new URL(entry.path, base).href);
    for (const path of [prefix(lang), prefix(lang) + 'recap/']) {
      await page.goto(new URL(path, base).href);
      const link = page.locator('head link[rel="alternate"][type="application/rss+xml"]');
      await expect(link).toHaveAttribute('href', path + 'index.xml');
      const items = await link.evaluate(async (element) => {
        const response = await fetch(element.href);
        const rss = new DOMParser().parseFromString(await response.text(), 'application/xml');
        return Array.from(rss.querySelectorAll('rss > channel > item > link'), (item) => item.textContent);
      });
      expect(items.sort(), path).toEqual(episodes.sort());
    }
  }
});

// These public URLs predate the card shortcodes. The leading hyphens came from emoji in the old headings.
const legacyHeadings = {
  '/aboutus/': ['ismerd-meg', 'fintet', 'marcsellot', 'tormakris-t', 'és-bencét'],
  '/en/aboutus/': ['meet', 'fint', 'marcsello', 'tormakris', 'and-bence'],
  '/stuff/': ['-hozd-el', '-hagyd-otthon'],
  '/en/stuff/': ['-bring', '-leave-at-home'],
};

test('organiser and packing list headings retain their original fragment links', async ({ page, prodSite }) => {
  await prodSite.attach(page);
  for (const [path, ids] of Object.entries(legacyHeadings)) {
    await page.goto(new URL(path, base).href);
    for (const id of ids) {
      const link = page.locator(`main :is(h2, h3)[id="${id}"] > a`);
      await expect(link).toBeVisible();
      expect(decodeURIComponent(await link.getAttribute('href')), path).toBe('#' + id);
    }
  }
});
