import { relative } from 'node:path';
import {
  auditAccessibility,
  base,
  checkLocalReferences,
  checkPageMetadata,
  config,
  expect,
  inspectDOM,
  languages,
  pages,
  prefix,
  test,
} from './fixtures.mjs';

const publishedPages = pages.filter(({ data }) => !data.draft);

test('published HTML inventory has no draft leaks or unexpected files', async ({ page, prodSite }) => {
  await prodSite.attach(page);
  const expected = [
    ...publishedPages.map(({ path }) => `${path}index.html`),
    ...languages.map((lang) => `${prefix(lang)}404.html`),
    `/${config.defaultContentLanguage}/index.html`,
  ];
  const actual = [...prodSite.files]
    .filter((file) => file.endsWith('.html'))
    .map((file) => '/' + relative(prodSite.root, file));
  expect(actual.sort()).toEqual(expected.sort());

  const alias = new URL(`/${config.defaultContentLanguage}/`, base);
  await page.goto(alias.href);
  await expect(page).toHaveURL(base.href);
});

test('unknown URLs return HTTP 404 with the bilingual 404 page and pass accessibility', async ({ page, prodSite }) => {
  await prodSite.attach(page);
  const response = await page.goto(new URL('/no-such-page/', base).href);
  expect(response.status()).toBe(404);
  const dom = await page.evaluate(inspectDOM);
  expect(dom.meta.robots).toContain('noindex');
  await expect(page.locator('#cag-page-title')).toBeVisible();
  await expect(page.locator('.cag-not-found section')).toHaveCount(languages.length);
  await auditAccessibility(page);
  await page.evaluate(async () => {
    document.documentElement.dataset.theme = 'dark';
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    );
  });
  await auditAccessibility(page);
});

for (const entry of publishedPages) {
  test(`route ${entry.path} renders valid links, images, metadata and WCAG 2.2 AA accessibility`, async ({
    page,
    prodSite,
  }) => {
    await prodSite.attach(page);
    const url = new URL(entry.path, base);
    const response = await page.goto(url.href);
    expect(response.status()).toBe(200);

    await page.locator('img').evaluateAll(async (imgs) => {
      for (const img of imgs) img.loading = 'eager';
      await Promise.all(imgs.map((img) => img.decode()));
    });

    const dom = await page.evaluate(inspectDOM);
    expect(dom.overflow, `Horizontal overflow at ${entry.path}`).toBe(false);
    expect(new Set(dom.ids).size, `Duplicate DOM IDs at ${entry.path}`).toBe(dom.ids.length);
    checkPageMetadata(entry, dom);
    checkLocalReferences(prodSite, url, dom);
    await auditAccessibility(page);
    await page.evaluate(async () => {
      document.documentElement.dataset.theme = 'dark';
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => {})),
      );
    });
    await auditAccessibility(page);
  });
}

for (const route of new Set(publishedPages.map((p) => p.route))) {
  test(`translation structural parity for /${route}`, async ({ page, prodSite }) => {
    await prodSite.attach(page);
    const pair = publishedPages.filter((p) => p.route === route);
    const counts = [];
    for (const entry of pair) {
      await page.goto(new URL(entry.path, base).href);
      counts.push((await page.evaluate(inspectDOM)).counts);
    }
    expect(counts[1]).toEqual(counts[0]);
  });
}
