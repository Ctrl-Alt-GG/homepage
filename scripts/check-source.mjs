#!/usr/bin/env node
// Checks the source for the rules that hold in every file and need no build:
//   - raw HTML (a tag or a comment) in any Markdown file under content/,
//     drafts included;
//   - the characters .github/instructions/prose-style.instructions.md bans:
//     em and en dashes, ellipsis characters, curly quotes, non-breaking
//     spaces and arrows, in any text file except that one;
//   - styling outside Tailwind (.github/instructions/tailwind-css.instructions.md):
//     CSS that is not Tailwind setup, and style attributes or <style>
//     elements in templates.
//
// `npm run check` runs it over every file git tracks or would add. Given
// paths, it checks only those, which is how the edit hook calls it:
//   node scripts/check-source.mjs content/about.md i18n/hu.yaml

import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// Committed, changed and new files; ignored ones (build output) are left out,
// and so are symlinks, whose targets are listed in their own right.
export function repositoryFiles() {
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  return listed.split('\0').filter((file) => file && lstatSync(resolve(ROOT, file), { throwIfNoEntry: false })?.isFile());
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
function markdown(file, source) {
  return rawHtml(source).map(({ line, excerpt }) => {
    const shown = excerpt.length > 80 ? `${excerpt.slice(0, 77)}...` : excerpt;
    return {
      message: `raw HTML in Markdown; use Markdown, or a shortcode that renders the markup from a template: \`${shown}\``,
      where: { file, line },
    };
  });
}

// ── Banned characters ──────────────────────────────────────────────────────

const ARROW = 'arrow; write "to", "becomes" or "leads to"';
const CURLY = 'curly quote; use a straight quote';
const GLYPHS = {
  '\u2014': 'em dash; use a comma, colon, semicolon, parentheses or two sentences',
  '\u2013': 'en dash; use a comma, or a plain hyphen in a range (10-15)',
  '\u2026': 'ellipsis character; use three periods',
  '\u2018': CURLY,
  '\u2019': CURLY,
  '\u201C': CURLY,
  '\u201D': CURLY,
  '\u00A0': 'non-breaking space; use a normal space',
  '\u2192': ARROW,
  '\u21D2': ARROW,
};
const GLYPH = new RegExp(`[${Object.keys(GLYPHS).join('')}]`, 'g');

// The prose rules name the glyphs, and the lock file is generated.
const UNCHECKED = new Set(['.github/instructions/prose-style.instructions.md', 'package-lock.json']);
const BINARY = /\.(avif|eot|gif|gz|ico|jpe?g|mp[34]|otf|pdf|png|ttf|webm|webp|woff2?|zip)$/i;

// The exceptions the prose rules allow. A proper noun or a BKK stop name that
// carries one of the glyphs gets an entry here, scoped to its file and line.
const ALLOWED = [
  // The arrow on the Care call-to-action button is a visual affordance.
  { file: /^i18n\/\w+\.yaml$/, glyph: '\u2192', line: (lines, i) => /^- id: care_cta_button\s*$/.test(lines[i - 1] ?? '') },
];

function typography(file, source) {
  const lines = source.split('\n');
  const findings = [];
  lines.forEach((text, i) => {
    const kinds = new Set();
    for (const [glyph] of text.matchAll(GLYPH)) {
      if (ALLOWED.some((allow) => allow.glyph === glyph && allow.file.test(file) && allow.line(lines, i))) continue;
      kinds.add(GLYPHS[glyph]);
    }
    for (const kind of kinds) findings.push({ message: kind, where: { file, line: i + 1 } });
  });
  return findings;
}

// ── Tailwind only ──────────────────────────────────────────────────────────

const lineAt = (text, index) => text.slice(0, index).split('\n').length;

// Top-level statements must be Tailwind setup; anything else is a stylesheet
// rule that belongs in a template as utility classes.
function stylesheet(file, source) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, blank);
  const findings = [];
  const flag = (index, message) => findings.push({ message, where: { file, line: lineAt(code, index) } });
  let depth = 0;
  let start = 0;
  let quote = null;
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '{' || c === ';') {
      const prelude = code.slice(start, i);
      const statement = prelude.trim();
      if (depth === 0 && statement && !/^@(import|custom-variant|font-face|theme)\b/.test(statement)) {
        const shown = statement.split('\n')[0].slice(0, 60);
        flag(start + prelude.length - prelude.trimStart().length,
          `CSS outside Tailwind setup: \`${shown}\`; main.css holds only @import, @custom-variant, @font-face and @theme, and styling is utility classes in the templates`);
      }
      if (c === '{') depth++;
      start = i + 1;
    } else if (c === '}') {
      depth = Math.max(0, depth - 1);
      start = i + 1;
    }
  }
  // Nested ones, which the loop above does not see.
  for (const match of code.matchAll(/@(apply|utility|layer)\b/g)) {
    if (findings.some(({ where }) => where.line === lineAt(code, match.index))) continue;
    flag(match.index, `@${match[1]} is not allowed; put utility classes on the element in its template`);
  }
  return findings;
}

function template(file, source) {
  const findings = [];
  source.split('\n').forEach((text, i) => {
    const where = { file, line: i + 1 };
    if (/<style[\s>]/i.test(text)) findings.push({ message: 'a <style> element; style with utility classes instead', where });
    if (/(^|\s)style\s*=/i.test(text)) {
      findings.push({ message: 'a style attribute; use utility classes, with an arbitrary value such as w-[37%] if needed', where });
    }
  });
  return findings;
}

// ── Entry points ───────────────────────────────────────────────────────────

// `files` are paths relative to the repository root, with forward slashes.
export function checkSource(files = repositoryFiles()) {
  const findings = [];
  for (const file of [...files].sort()) {
    if (BINARY.test(file)) continue;
    const buffer = readFileSync(resolve(ROOT, file));
    if (buffer.subarray(0, 8000).includes(0)) continue;
    const source = buffer.toString('utf8');
    if (/^content\/.*\.md$/.test(file)) findings.push(...markdown(file, source));
    if (!UNCHECKED.has(file)) findings.push(...typography(file, source));
    if (/^assets\/css\/.*\.css$/.test(file)) findings.push(...stylesheet(file, source));
    if (/^layouts\/.*\.html$/.test(file)) findings.push(...template(file, source));
  }
  return findings.sort((a, b) => a.where.file.localeCompare(b.where.file) || a.where.line - b.where.line);
}

// Keeps the given paths that are inside the repository and not ignored.
export function sourceFiles(paths) {
  const known = new Set(repositoryFiles());
  return paths
    .map((path) => relative(ROOT, resolve(path)).split(sep).join('/'))
    .filter((file) => known.has(file));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const paths = process.argv.slice(2);
  const files = paths.length ? sourceFiles(paths) : repositoryFiles();
  const findings = checkSource(files);
  for (const { message, where } of findings) console.error(`${where.file}:${where.line}: ${message}`);
  console.log(`check-source: ${files.length} file(s) checked, ${findings.length} error(s).`);
  process.exit(findings.length ? 1 : 0);
}
