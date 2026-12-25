import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import sharp from 'sharp';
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

test('shipped assets strip photo metadata, omit originals and keep Azure/nginx headers aligned', async ({ prodSite }) => {
  const digest = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
  const originals = new Set(globSync('content/recap/**/*.{jpg,jpeg,png,webp,avif}').map(digest));

  for (const file of prodSite.files) {
    if (!/\.(jpe?g|png|webp|avif)$/i.test(file)) continue;
    expect(originals.has(digest(file)), `Original photo published as ${file}`).toBe(false);
    const { exif, xmp, iptc, width, height } = await sharp(file).metadata();
    expect(exif || xmp || iptc, `Private metadata in ${file}`).toBeUndefined();
    if (relative(prodSite.root, file).split('/').includes('recap')) {
      expect(Math.max(width, height), `Oversized recap image in ${file}`).toBeLessThanOrEqual(2048);
    }
  }

  expect(prodSite.lookup(new URL(prodSite.swa.responseOverrides['404'].rewrite, base))).toBeTruthy();
  const nginxConf = readFileSync('nginx/default.conf', 'utf8');
  for (const header of Object.keys(prodSite.swa.globalHeaders)) {
    expect(nginxConf, `nginx/default.conf missing ${header}`).toContain(`add_header ${header} `);
  }
  for (const manifestPath of ['site.webmanifest', 'en/site.webmanifest']) {
    const manifest = JSON.parse(readFileSync(join(prodSite.root, manifestPath), 'utf8'));
    for (const icon of manifest.icons) {
      expect(prodSite.lookup(new URL(icon.src, base)), icon.src).toBeTruthy();
    }
  }
});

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

test('stacked text in game cards and organiser bios does not touch', async ({ page, prodSite }) => {
  await prodSite.attach(page);
  for (const [path, stack] of [
    ['/program/', '.cag-game-meta:has(> p + p)'],
    ['/aboutus/', '.cag-card-desc:has(> p + p)'],
  ]) {
    await page.goto(new URL(path, base).href);
    const gaps = await page.locator(stack).evaluateAll((stacks) =>
      stacks.flatMap(({ children }) =>
        Array.from(children)
          .slice(1)
          .map((child, i) => child.getBoundingClientRect().top - children[i].getBoundingClientRect().bottom),
      ),
    );
    expect(gaps.length, path).toBeGreaterThan(0);
    expect(Math.min(...gaps), `Touching text at ${path}`).toBeGreaterThanOrEqual(4);
  }
});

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
