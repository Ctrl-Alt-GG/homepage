#!/usr/bin/env node
// Checks the rendered site in public/ (or the directory given as the first
// argument) after a production build. Run it with `npm run check`.
//
// Errors, which fail the run:
//   - a local link, image, script, stylesheet or CSS url() that points at a
//     file the build did not produce;
//   - an image served from another host (game covers must be local);
//   - a missing 404 page, for Azure's 404 override and for every language;
//   - a page, feature card or gallery photo missing from one language;
//   - a draft page, in either language, that reached the artifact;
//   - a published content page without its own description or summary in
//     front matter, or whose description, Open Graph and Twitter tags
//     disagree, run long, look like a placeholder, or lack a share image;
//   - raw HTML (a tag or a comment) in any Markdown file under content/,
//     drafts included, reported with its file and line.
//
// On GitHub Actions the findings also become annotations and a job summary.

import { existsSync, readFileSync, readdirSync, statSync, appendFileSync } from 'node:fs';
import { join, relative, resolve as resolvePath, sep, posix } from 'node:path';

const ROOT = process.cwd();
const PUBLIC = resolvePath(ROOT, process.argv[2] || 'public');
const CONTENT = join(ROOT, 'content');
const MAX_DESCRIPTION = 160;


// `where` is an optional { file, line } in the repository.
const errors = [];
const error = (message, where) => errors.push({ message, where });

// ── Site configuration (only the few keys this script needs) ───────────────

const hugoConfig = readFileSync(join(ROOT, 'hugo.yaml'), 'utf8');
const baseURL = new URL(/^baseURL:\s*"?([^"\s]+)"?/m.exec(hugoConfig)[1]);
const defaultLanguage = /^defaultContentLanguage:\s*"?(\w+)"?/m.exec(hugoConfig)[1];
const languagesBlock = /^languages:\n((?:[ \t]+.*\n|\n)+)/m.exec(hugoConfig)[1];
const languages = [...languagesBlock.matchAll(/^ {2}(\w+):\s*$/gm)].map((m) => m[1]);
const otherLanguages = languages.filter((lang) => lang !== defaultLanguage);

// ── Files in the artifact ──────────────────────────────────────────────────

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...walk(path));
    else files.push(path);
  }
  return files;
}

if (!existsSync(PUBLIC)) {
  console.error(`check-site: ${relative(ROOT, PUBLIC)} does not exist. Run \`npm run build\` first.`);
  process.exit(1);
}

const toWebPath = (file) => '/' + relative(PUBLIC, file).split(sep).join('/');
const artifact = new Set(walk(PUBLIC).map(toWebPath));
const htmlFiles = [...artifact].filter((path) => path.endsWith('.html'));

// /recap/ is served by /recap/index.html; /recap by the same file after a redirect.
function servedFile(pathname) {
  if (pathname.endsWith('/')) return artifact.has(pathname + 'index.html') ? pathname + 'index.html' : null;
  if (artifact.has(pathname)) return pathname;
  if (artifact.has(pathname + '/index.html')) return pathname + '/index.html';
  return null;
}

// /recap/index.html -> /recap/, /404.html stays as it is.
const routeOf = (path) => path.replace(/(^|\/)index\.html$/, '$1');

// ── HTML parsing, just enough for attributes ───────────────────────────────

function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, entity) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith('#x')) return String.fromCodePoint(parseInt(lower.slice(2), 16));
    if (lower.startsWith('#')) return String.fromCodePoint(parseInt(lower.slice(1), 10));
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[lower];
  });
}

function parseTags(html) {
  // Script and style bodies, and comments, are not markup.
  let markup = html;
  let previous;
  do {
    previous = markup;
    markup = markup.replace(/<!--[\s\S]*?-->/g, '');
  } while (markup !== previous);
  markup = markup.replace(/(<(script|style)\b[^>]*>)[\s\S]*?(<\/\2>)/gi, '$1$3');
  const tags = [];
  for (const match of markup.matchAll(/<([a-zA-Z][a-zA-Z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/g)) {
    const attrs = {};
    for (const attr of match[2].matchAll(/([^\s"'=<>`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      attrs[attr[1].toLowerCase()] = decodeEntities(attr[2] ?? attr[3] ?? attr[4] ?? '');
    }
    tags.push({ name: match[1].toLowerCase(), attrs, index: match.index });
  }
  return tags;
}

// ── Local references ───────────────────────────────────────────────────────

// Resolves a URL found on `page`. Returns null for anything that is not a
// fetchable resource (mailto:, tel:, javascript:, data:, fragments, empty).
function resolve(value, page) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('#') || /^(mailto|tel|javascript|data):/i.test(trimmed)) return null;
  let url;
  try {
    url = new URL(trimmed, new URL(page, baseURL));
  } catch {
    return { invalid: true };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.host !== baseURL.host) return { external: true, url };
  return { local: true, url, pathname: decodeURI(url.pathname) };
}

function checkLocal(value, page, what) {
  const target = resolve(value, page);
  if (!target) return;
  if (target.invalid) error(`${page}: ${what} has an invalid URL: ${value}`);
  else if (target.local && !servedFile(target.pathname)) error(`${page}: ${what} points at a missing file: ${target.pathname}`);
}

const srcsetUrls = (srcset) => srcset.split(',').map((candidate) => candidate.trim().split(/\s+/)[0]).filter(Boolean);

const pages = new Map(); // web path -> { tags, isAlias }

for (const page of htmlFiles) {
  const html = readFileSync(join(PUBLIC, page), 'utf8');
  const tags = parseTags(html);
  const isAlias = tags.some((tag) => tag.name === 'meta' && (tag.attrs['http-equiv'] || '').toLowerCase() === 'refresh');
  pages.set(page, { tags, isAlias });

  for (const { name, attrs } of tags) {
    if (attrs.href !== undefined && (name === 'a' || name === 'link' || name === 'area')) {
      checkLocal(attrs.href, page, `<${name} href>`);
    }
    if (attrs.src !== undefined && ['img', 'script', 'source', 'iframe', 'video', 'audio', 'track'].includes(name)) {
      checkLocal(attrs.src, page, `<${name} src>`);
    }
    if (attrs.srcset !== undefined) {
      for (const candidate of srcsetUrls(attrs.srcset)) checkLocal(candidate, page, `<${name} srcset>`);
    }
    if (name === 'meta' && /^(og:image|og:url|twitter:image)$/.test(attrs.property || attrs.name || '')) {
      checkLocal(attrs.content || '', page, `<meta ${attrs.property || attrs.name}>`);
    }

    // Images must not depend on a third party being up.
    if (name === 'img' || name === 'source') {
      for (const candidate of [attrs.src, ...(attrs.srcset ? srcsetUrls(attrs.srcset) : [])]) {
        if (!candidate) continue;
        const target = resolve(candidate, page);
        if (target && target.external) error(`${page}: <${name}> loads a third-party image: ${candidate}`);
      }
    }

  }
}

for (const sheet of [...artifact].filter((path) => path.endsWith('.css'))) {
  const css = readFileSync(join(PUBLIC, sheet), 'utf8');
  for (const match of css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/g)) {
    checkLocal(match[1] ?? match[2] ?? match[3] ?? '', sheet, 'CSS url()');
  }
}

// ── 404 pages ──────────────────────────────────────────────────────────────

const swaConfigPath = join(ROOT, 'static', 'staticwebapp.config.json');
if (existsSync(swaConfigPath)) {
  const overrides = JSON.parse(readFileSync(swaConfigPath, 'utf8')).responseOverrides || {};
  for (const [status, override] of Object.entries(overrides)) {
    if (override.rewrite && !servedFile(override.rewrite)) {
      error(`staticwebapp.config.json: the ${status} override rewrites to ${override.rewrite}, which the build did not produce`);
    }
  }
}
for (const lang of languages) {
  const page = lang === defaultLanguage ? '/404.html' : `/${lang}/404.html`;
  if (!artifact.has(page)) error(`${page} is missing: unknown URLs would get the server's bare error page`);
}

// ── Language parity ────────────────────────────────────────────────────────

const translations = new Map();
for (const [page, { isAlias, tags }] of pages) {
  if (isAlias) continue;
  const lang = otherLanguages.find((other) => page.startsWith(`/${other}/`)) || defaultLanguage;
  const route = lang === defaultLanguage ? routeOf(page) : routeOf(page.slice(lang.length + 1));
  if (!translations.has(route)) translations.set(route, new Map());
  translations.get(route).set(lang, tags);
}
for (const [route, localized] of translations) {
  const missing = languages.filter((lang) => !localized.has(lang));
  if (missing.length) {
    error(`${route} is published without a translation in: ${missing.join(', ')}`);
    continue;
  }
  for (const marker of ['cag-card', 'cag-gallery-link']) {
    const counts = languages.map((lang) =>
      localized.get(lang).filter(({ attrs }) => attrs.class?.split(/\s+/).includes(marker)).length);
    if (new Set(counts).size > 1) {
      const details = languages.map((lang, i) => `${lang} ${counts[i]}`).join(', ');
      error(`${route} has different ${marker} counts (${details})`);
    }
  }
}

// ── Content pages: drafts and descriptions ─────────────────────────────────

function frontMatter(file) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'));
  const fields = {};
  if (!match) return fields;
  for (const line of match[1].split(/\r?\n/)) {
    const field = /^(\w+):\s*(.*)$/.exec(line);
    if (field) fields[field[1]] = field[2].replace(/^["']|["']$/g, '').trim();
  }
  return fields;
}

// content/recap/third-episode/index.en.md -> { lang: 'en', page: '/en/recap/third-episode/index.html' }
function contentPage(file) {
  const parts = relative(CONTENT, file).split(sep);
  const name = parts.pop();
  const match = /^(.*?)(?:\.(\w+))?\.md$/.exec(name);
  const stem = match[1];
  const lang = languages.includes(match[2]) ? match[2] : defaultLanguage;
  if (stem !== '_index' && stem !== 'index') parts.push(stem);
  const dir = parts.map((part) => part.toLowerCase()).join('/');
  const prefix = lang === defaultLanguage ? '' : `/${lang}`;
  return { lang, page: posix.join(prefix + '/', dir, 'index.html') };
}

const meta = (tags, key) => {
  const tag = tags.find((t) => t.name === 'meta' && (t.attrs.name === key || t.attrs.property === key));
  return tag ? tag.attrs.content || '' : undefined;
};

for (const file of walk(CONTENT).filter((path) => path.endsWith('.md')).sort()) {
  const source = relative(ROOT, file);
  const fields = frontMatter(file);
  const { page } = contentPage(file);

  if (fields.draft === 'true') {
    if (artifact.has(page)) error(`${source} is a draft, but ${routeOf(page)} is in the artifact`);
    continue;
  }
  if (!pages.has(page)) {
    error(`${source} is not a draft, but ${routeOf(page)} is missing from the artifact`);
    continue;
  }

  if (!fields.description && !fields.summary) {
    error(`${source} has no description or summary in its front matter, so search results and shares fall back to a generic text`);
  }

  const { tags } = pages.get(page);
  const description = meta(tags, 'description');
  if (!description) {
    error(`${page}: no <meta name="description">`);
    continue;
  }
  if (description.length > MAX_DESCRIPTION) {
    error(`${page}: the description is ${description.length} characters; keep it under ${MAX_DESCRIPTION + 1}`);
  }
  if (/placeholder|lorem ipsum|\btodo\b|\btbd\b/i.test(description)) {
    error(`${page}: the description looks unfinished: "${description}"`);
  }
  for (const key of ['og:description', 'twitter:description']) {
    if (meta(tags, key) !== description) error(`${page}: ${key} differs from the meta description`);
  }
  if (!meta(tags, 'og:image')) error(`${page}: no og:image, so shares show no picture`);
  else if (!meta(tags, 'og:image:alt')) error(`${page}: og:image has no og:image:alt`);
  if (!meta(tags, 'twitter:card')) error(`${page}: no twitter:card`);
}

// ── Raw HTML in Markdown-only pages ────────────────────────────────────────

// Spaces out a match but keeps its line breaks, so what is left keeps its line.
const blank = (text) => text.replace(/[^\n]/g, ' ');

function blankFencedCode(text) {
  let fence = null; // the opening marker, while inside a fenced block
  return text.split('\n').map((line) => {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence === null) {
      if (!marker) return line;
      fence = marker[1];
    } else if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) {
      fence = null;
    }
    return blank(line);
  }).join('\n');
}

// Finds the lines where CommonMark would pass HTML through: tags, including
// the start of a block whose attributes run onto the next lines, comments,
// processing instructions and declarations. Front matter, shortcode calls
// (Hugo expands them before Markdown is parsed), code, autolinks and escaped
// `<` are not HTML.
function rawHtml(source) {
  let text = source.replace(/^(---|\+\+\+)\r?\n[\s\S]*?\r?\n\1[ \t]*(?=\r?\n|$)/, blank);
  text = blankFencedCode(text);
  text = text.replace(/\{\{<[\s\S]*?>\}\}|\{\{%[\s\S]*?%\}\}/g, blank);
  text = text.replace(/(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?(?<!`)\1(?!`)/g, blank);
  text = text.replace(/\\</g, '  ');
  text = text.replace(/<[A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*>|<[^\s<>@]+@[^\s<>@]+>/g, blank);
  const lines = source.split('\n');
  const found = new Set();
  for (const match of text.matchAll(/<!--|<\?|<![A-Za-z[]|<\/?[A-Za-z][A-Za-z0-9-]*(?=[\s/>]|$)/gm)) {
    found.add(text.slice(0, match.index).split('\n').length);
  }
  return [...found].map((line) => ({ line, excerpt: lines[line - 1].trim() }));
}

// Content is Markdown and shortcode calls only. Markup belongs in a template
// (a shortcode or a render hook), where it can be reviewed once and reused.
for (const path of walk(CONTENT).filter((file) => file.endsWith('.md')).sort()) {
  const file = relative(ROOT, path);
  for (const { line, excerpt } of rawHtml(readFileSync(path, 'utf8'))) {
    const shown = excerpt.length > 80 ? `${excerpt.slice(0, 77)}...` : excerpt;
    error(`raw HTML in Markdown; use Markdown, or a shortcode that renders the markup from a template: \`${shown}\``, { file, line });
  }
}

// ── Report ─────────────────────────────────────────────────────────────────

const inActions = process.env.GITHUB_ACTIONS === 'true';
const escapeAnnotation = (text) => text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const escapeProperty = (text) => escapeAnnotation(text).replace(/:/g, '%3A').replace(/,/g, '%2C');
const describe = ({ message, where }) => (where ? `${where.file}:${where.line}: ${message}` : message);

for (const finding of errors) {
  const { message, where } = finding;
  const location = where ? `file=${escapeProperty(where.file)},line=${where.line},` : '';
  console.error(inActions ? `::error ${location}title=Site check::${escapeAnnotation(message)}` : `error: ${describe(finding)}`);
}

if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = ['## Rendered site check', ''];
  lines.push(errors.length ? `${errors.length} error(s).` : 'Passed.');
  if (errors.length) lines.push('');
  for (const finding of errors) lines.push(`- ${describe(finding)}`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}

console.log(`check-site: ${htmlFiles.length} pages checked, ${errors.length} error(s).`);
process.exit(errors.length ? 1 : 0);
