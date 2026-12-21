#!/usr/bin/env node
// Source checks for Markdown, data schemas (games, schedule, venue), and typography rules.

import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

const loadSchema = (name) => ajv.compile(JSON.parse(readFileSync(resolve(ROOT, `schemas/${name}`), 'utf8')));
const validateGamesSchema = loadSchema('games.schema.json');
const validateScheduleSchema = loadSchema('schedule.schema.json');
const validateVenueSchema = loadSchema('venue.schema.json');

export function repositoryFiles() {
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  return listed.split('\0').filter((file) => file && lstatSync(resolve(ROOT, file), { throwIfNoEntry: false })?.isFile());
}

const parser = new MarkdownIt('commonmark', { html: true });

export function checkMarkdown(file, source) {
  const blank = (text) => text.replace(/[^\n]/g, '');
  let body = source;
  if (/^---\r?\n/.test(source)) {
    const parsed = matter(source);
    const prefixLength = source.length - parsed.content.length;
    body = blank(source.slice(0, prefixLength)) + parsed.content;
  }
  body = body.replace(/\{\{<[\s\S]*?>\}\}|\{\{%[\s\S]*?%\}\}/g, (call) => 'shortcode' + blank(call));
  const findings = [];
  for (const token of parser.parse(body, {})) {
    if (token.type !== 'html_block' && !token.children?.some((child) => child.type === 'html_inline')) continue;
    findings.push({
      message: 'raw HTML in Markdown. Use Markdown or a shortcode.',
      where: { file, line: token.map[0] + 1 },
    });
  }
  return findings;
}

function collectSchemaErrors(validate, data, file) {
  if (validate(data)) return [];
  return (validate.errors ?? []).map((err) => ({
    message: `schema error at ${err.instancePath || '/'}: ${err.message}`,
    where: { file, line: 1 },
  }));
}

export function checkGamesData(file, source) {
  let data;
  try {
    data = parseYaml(source);
  } catch (error) {
    return [{ message: `invalid YAML: ${error.message}`, where: { file, line: 1 } }];
  }
  const findings = collectSchemaErrors(validateGamesSchema, data, file);
  if (data && typeof data === 'object') {
    const ordersByGroup = new Map();
    const steamStore = /^https:\/\/store\.steampowered\.com\/app\/[0-9]+\//;
    for (const [slug, game] of Object.entries(data)) {
      if (!game || typeof game !== 'object') continue;
      if (typeof game.url === 'string' && /(steampowered|steamcommunity)\.com/.test(game.url) && !steamStore.test(game.url)) {
        findings.push({
          message: `${slug}: Steam URL must point to a store app page (https://store.steampowered.com/app/<id>/...)`,
          where: { file, line: 1 },
        });
      }
      if (game.group && Number.isInteger(game.order)) {
        const key = `${game.group}:${game.order}`;
        if (ordersByGroup.has(key)) {
          findings.push({
            message: `${slug}: duplicate order ${game.order} in group "${game.group}" (already used by ${ordersByGroup.get(key)})`,
            where: { file, line: 1 },
          });
        } else {
          ordersByGroup.set(key, slug);
        }
      }
    }
  }
  return findings;
}

export function checkScheduleData(file, source, knownGames) {
  let data;
  try {
    data = parseYaml(source);
  } catch (error) {
    return [{ message: `invalid YAML: ${error.message}`, where: { file, line: 1 } }];
  }
  const findings = collectSchemaErrors(validateScheduleSchema, data, file);
  if (knownGames && Array.isArray(data?.entries)) {
    for (const entry of data.entries) {
      if (entry?.game && !(entry.game in knownGames)) {
        findings.push({
          message: `schedule entry at ${entry.time} references unknown game slug "${entry.game}"`,
          where: { file, line: 1 },
        });
      }
    }
  }
  return findings;
}

export function checkVenueData(file, source) {
  let data;
  try {
    data = parseYaml(source);
  } catch (error) {
    return [{ message: `invalid YAML: ${error.message}`, where: { file, line: 1 } }];
  }
  return collectSchemaErrors(validateVenueSchema, data, file);
}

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

const UNCHECKED = new Set(['package-lock.json']);
const BINARY = /\.(avif|eot|gif|gz|ico|jpe?g|mp[34]|otf|pdf|png|ttf|webm|webp|woff2?|zip)$/i;

const ALLOWED = [
  { file: /^i18n\/\w+\.yaml$/, glyph: '\u2192', line: (lines, i) => /^care_cta_button:\s/.test(lines[i] ?? '') },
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

export function checkSource(files = repositoryFiles()) {
  const findings = [];
  const gamesPath = resolve(ROOT, 'data/games.yaml');
  const knownGames = existsSync(gamesPath) ? parseYaml(readFileSync(gamesPath, 'utf8')) : null;

  for (const file of [...files].sort()) {
    if (BINARY.test(file)) continue;
    const buffer = readFileSync(resolve(ROOT, file));
    if (buffer.subarray(0, 8000).includes(0)) continue;
    const source = buffer.toString('utf8');
    if (/^content\/.*\.md$/.test(file)) findings.push(...checkMarkdown(file, source));
    if (file === 'data/games.yaml') findings.push(...checkGamesData(file, source));
    if (file === 'data/schedule.yaml') findings.push(...checkScheduleData(file, source, knownGames));
    if (file === 'data/venue.yaml') findings.push(...checkVenueData(file, source));
    if (!UNCHECKED.has(file)) findings.push(...typography(file, source));
  }
  return findings.sort((a, b) => a.where.file.localeCompare(b.where.file) || a.where.line - b.where.line);
}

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
