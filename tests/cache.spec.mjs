import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { base, config, expect, pages, test } from './fixtures.mjs';

const immutable = 'public, max-age=31536000, immutable';
const publishedPages = pages.filter(({ data }) => !data.draft);

test('Azure revalidates stable URLs and only caches versioned assets as immutable', ({ prodSite }) => {
  // The source tests also verify each vendor mount against the installed package version.
  const vendors = new Set(config.module.mounts
    .filter(({ target }) => /^(?:static|assets)\/vendor\//.test(target))
    .flatMap(({ target, files }) => files.map((name) => target.replace(/^(?:static|assets)/, '') + '/' + name)));
  expect(prodSite.swa.globalHeaders['Cache-Control']).toBe('no-cache');
  for (const file of prodSite.files) {
    const path = '/' + relative(prodSite.root, file);
    const hash = path.match(/\.([0-9a-f]{64})\.[^.]+$/)?.[1];
    if (hash) {
      expect(createHash('sha256').update(readFileSync(file)).digest('hex'), path).toBe(hash);
    }
    const policy = hash || vendors.has(path) ? immutable : 'no-cache';
    expect(prodSite.headersFor(path, file)['Cache-Control'], path).toBe(policy);
    if (path.endsWith('/index.html')) {
      const directory = path.slice(0, -'index.html'.length);
      expect(prodSite.headersFor(directory, file)['Cache-Control'], directory).toBe('no-cache');
    }
  }
});

test('every published page and manifest points to fingerprinted assets', async ({ page, prodSite }) => {
  await prodSite.attach(page);
  for (const entry of publishedPages) {
    await page.goto(new URL(entry.path, base).href);
    const urls = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="stylesheet"], script[src], main img')
      .evaluateAll((nodes) => nodes.map((node) => node.href || node.src));
    for (const url of urls) {
      const { pathname } = new URL(url, base);
      expect(pathname, `${entry.path} -> ${pathname}`).toMatch(/\.[0-9a-f]{64}\.[^.]+$/);
    }
  }
  await page.goto(config.baseURL);
  const manifest = await page.locator('link[rel="manifest"]').evaluate(async (link) => (await fetch(link.href)).json());
  for (const icon of manifest.icons) {
    const { pathname } = new URL(icon.src, base);
    expect(pathname).toMatch(/\.[0-9a-f]{64}\.[^.]+$/);
  }
});
