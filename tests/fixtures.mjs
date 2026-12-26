import { spawnSync } from 'node:child_process';
import { copyFileSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, posix } from 'node:path';
import matter from 'gray-matter';
import { parse } from 'yaml';
import { test as baseTest, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';

export { expect };

export const config = parse(readFileSync('hugo.yaml', 'utf8'));
export const languages = Object.keys(config.languages);
export const base = new URL(config.baseURL);
export const prefix = (lang) => (lang === config.defaultContentLanguage ? '/' : `/${lang}/`);
export const games = parse(readFileSync('data/games.yaml', 'utf8'));
export const schedule = parse(readFileSync('data/schedule.yaml', 'utf8'));
export const venue = parse(readFileSync('data/venue.yaml', 'utf8'));
export const productionDir = process.env.HUGO_PUBLIC_DIR || 'public';

export const pages = globSync('**/*.md', { cwd: 'content' })
  .sort()
  .map((relPath) => {
    const file = join('content', relPath);
    const source = readFileSync(file, 'utf8');
    if (!/^---\r?\n/.test(source)) throw new Error(`${file} needs YAML front matter`);
    const { data } = matter(source, { engines: { yaml: parse } });
    const lang = languages.find((key) => relPath.endsWith(`.${key}.md`)) ?? config.defaultContentLanguage;
    const suffix = lang === config.defaultContentLanguage ? '.md' : `.${lang}.md`;
    const route = relPath.slice(0, -suffix.length).replace(/(^|\/)_?index$/, '');
    return { file, lang, route, path: posix.join(prefix(lang), route, '/'), data };
  });

const DEFAULT_MIMES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

export function buildSite(root, { append = '', frontMatter = '', cag, drafts = false, failure } = {}) {
  const dist = join(root, 'site');
  const args = ['--destination', dist, '--printI18nWarnings', '--environment', 'production'];
  if (!failure) args.push('--minify');
  if (drafts) args.push('--buildDrafts');
  if (cag) {
    const file = join(root, 'config.json');
    writeFileSync(file, JSON.stringify({ params: { cag } }));
    args.push('--config', `hugo.yaml,${file}`);
  }
  if (append || frontMatter) {
    const dir = join(root, 'content');
    mkdirSync(dir, { recursive: true });
    copyFileSync('content/gamingroom.webp', join(dir, 'gamingroom.webp'));
    for (const lang of languages) {
      const file = lang === config.defaultContentLanguage ? '_index.md' : `_index.${lang}.md`;
      writeFileSync(
        join(dir, file),
        '---\ntitle: Fixture\nweight: 0\nimages:\n  - gamingroom.webp\nresources:\n  - src: gamingroom.webp\n    params:\n      alt: Fixture room\n' +
          frontMatter +
          '---\n\n' +
          append +
          '\n',
      );
    }
    args.push('--contentDir', dir);
  }
  const result = spawnSync('hugo', args, { encoding: 'utf8' });
  if (result.error) throw result.error;
  const output = result.stdout + result.stderr;
  if (failure) {
    expect(result.status, output).not.toBe(0);
    expect(output).toMatch(failure);
  } else {
    expect(result.status, output).toBe(0);
    expect(output).not.toContain('i18n|MISSING_TRANSLATION');
  }
  return dist;
}

const HTML_ID_ATTR = /[\s"']id=(?:"([^"]+)"|'([^']+)'|([^\s"'=<>`]+))/g;

function matchRoutePattern(pattern, pathname) {
  if (pattern.endsWith('/*')) {
    return pathname.startsWith(pattern.slice(0, -1));
  }
  return pattern === pathname;
}

export function createStaticSite(root) {
  const files = new Set(
    globSync('**/*', { cwd: root, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name)),
  );
  const swa = JSON.parse(readFileSync(join(root, 'staticwebapp.config.json'), 'utf8'));
  const idCache = new Map();

  function lookup(url) {
    const name = decodeURIComponent(url.pathname);
    if (name.includes('\\') || name.split('/').includes('..')) return undefined;
    const candidate = join(root, name);
    return [candidate, join(candidate, 'index.html')].find((file) => files.has(file));
  }

  function idsFor(filePath) {
    let ids = idCache.get(filePath);
    if (!ids) {
      const html = readFileSync(filePath, 'utf8');
      ids = new Set(Array.from(html.matchAll(HTML_ID_ATTR), (m) => m[1] ?? m[2] ?? m[3]));
      idCache.set(filePath, ids);
    }
    return ids;
  }

  function headersFor(pathname, filePath) {
    const ext = extname(filePath).toLowerCase();
    const contentType = swa.mimeTypes?.[ext] || DEFAULT_MIMES[ext] || 'application/octet-stream';
    const routeRule = swa.routes?.find((rule) => matchRoutePattern(rule.route, pathname));
    return {
      ...swa.globalHeaders,
      ...(routeRule?.headers ?? {}),
      'Content-Type': contentType,
    };
  }

  async function attach(page) {
    page.on('pageerror', (error) => expect.soft(error, page.url()).toBeUndefined());
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== base.origin) return route.abort();
      const filePath = lookup(url);
      if (!filePath) {
        const fallbackUrl = new URL(swa.responseOverrides?.['404']?.rewrite || '/404.html', base);
        const fallbackFile = lookup(fallbackUrl);
        if (fallbackFile) {
          return route.fulfill({
            status: 404,
            path: fallbackFile,
            headers: headersFor(fallbackUrl.pathname, fallbackFile),
          });
        }
        return route.fulfill({ status: 404, body: 'Not found' });
      }
      return route.fulfill({
        status: 200,
        path: filePath,
        headers: headersFor(url.pathname, filePath),
      });
    });
  }

  return { root, files, swa, lookup, idsFor, headersFor, attach };
}

export const test = baseTest.extend({
  prodSite: [
    async ({}, use) => {
      await use(createStaticSite(productionDir));
    },
    { scope: 'worker' },
  ],
  draftSite: [
    async ({}, use) => {
      const tmp = mkdtempSync(join(tmpdir(), 'cag-drafts-'));
      try {
        const dist = buildSite(tmp, { drafts: true });
        await use(createStaticSite(dist));
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    },
    { scope: 'worker' },
  ],
});

export async function auditAccessibility(page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  for (const rule of violations) {
    const failures = rule.nodes.map(({ target, failureSummary }) => `${target} ${failureSummary}`);
    expect.soft(failures, `${page.url()} ${rule.id}: ${rule.help}`).toEqual([]);
  }
}

export async function activePhoto(page) {
  const image = page.locator('.pswp__item[aria-hidden="false"] img:not(.pswp__img--placeholder)');
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
}

export function inspectDOM() {
  const all = (selector) => Array.from(document.querySelectorAll(selector));
  const links = all('a[href], area[href], link[href]').map((node) => node.getAttribute('href'));
  const images = all('img, source[src], video[poster]').map((node) => node.poster || node.getAttribute('src'));
  for (const node of all('[srcset]')) {
    for (const src of node.getAttribute('srcset').split(',')) {
      images.push(src.trim().split(/\s+/)[0]);
    }
  }
  const meta = Object.fromEntries(
    all('meta[content]').map((node) => [node.name || node.getAttribute('property'), node.content]),
  );
  images.push(...[meta['og:image'], meta['twitter:image']].filter(Boolean));
  if (meta['og:url']) links.push(meta['og:url']);
  for (const node of all('script[src], video[src], audio[src], track[src], iframe[src]')) links.push(node.src);
  return {
    links,
    images,
    meta,
    ids: all('[id]').map((node) => node.id),
    counts: ['.cag-card', '.cag-gallery-link', '.cag-episodes li', '.cag-game-row'].map((sel) => all(sel).length),
    canonical: document.querySelector('link[rel=canonical]')?.href,
    alternatives: Object.fromEntries(all('link[rel=alternate][hreflang]').map((node) => [node.hreflang, node.href])),
    overflow: document.documentElement.scrollWidth > innerWidth,
  };
}

export function checkPageMetadata({ route, path }, { meta, canonical, alternatives }) {
  const description = meta.description;
  expect(description, path).toBeTruthy();
  expect(description.length, path).toBeLessThanOrEqual(160);
  expect(description, path).not.toMatch(/placeholder|lorem ipsum|\btodo\b|\btbd\b/i);
  for (const key of ['og:description', 'twitter:description']) expect(meta[key], path).toBe(description);
  for (const key of ['og:image', 'og:image:alt', 'twitter:card', 'twitter:image']) expect(meta[key], path).toBeTruthy();
  expect(canonical, path).toBe(new URL(path, base).href);
  for (const pair of pages.filter((entry) => entry.route === route)) {
    const href = new URL(pair.path, base).href;
    expect(alternatives[pair.lang], path).toBe(href);
    if (pair.lang === config.defaultContentLanguage) expect(alternatives['x-default'], path).toBe(href);
  }
}

export function checkLocalReferences(site, pageUrl, dom) {
  const fragments = [];
  for (const [sources, localOnly] of [
    [dom.links, false],
    [dom.images, true],
  ]) {
    for (const value of sources) {
      expect(value?.trim(), `Empty URL at ${pageUrl.pathname}`).toBeTruthy();
      const target = new URL(value, pageUrl);
      if (localOnly) expect(target.origin, `External image at ${pageUrl.pathname}: ${value}`).toBe(base.origin);
      if (target.origin !== base.origin) continue;
      const file = site.lookup(target);
      expect.soft(file, `Broken local reference at ${pageUrl.pathname}: ${value}`).toBeTruthy();
      if (file?.endsWith('.html') && target.hash) {
        fragments.push({ file, hash: decodeURIComponent(target.hash.slice(1)), raw: target.href });
      }
    }
  }
  for (const { file, hash, raw } of fragments) {
    expect.soft(site.idsFor(file).has(hash), `Missing anchor ${raw}`).toBe(true);
  }
}
