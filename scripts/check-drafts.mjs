#!/usr/bin/env node
// Builds the site with drafts, in memory, and fails when Hugo reports a missing
// translation or the build itself fails. Draft pages (the schedule and the
// venue between events) are left out of the production build, so this is
// where their gaps show up before they are published. Run it with
// `npm run check:drafts`; Hugo must be on the PATH.

import { spawnSync } from 'node:child_process';

const result = spawnSync('hugo', ['--buildDrafts', '--printI18nWarnings', '--renderToMemory'], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});

if (result.error) {
  console.error(`check-drafts: could not run hugo: ${result.error.message}`);
  process.exit(1);
}

const output = `${result.stdout}${result.stderr}`;
const missing = output.split('\n').filter((line) => line.includes('i18n|MISSING_TRANSLATION'));
const inActions = process.env.GITHUB_ACTIONS === 'true';

for (const line of missing) {
  // WARN  i18n|MISSING_TRANSLATION|en|venue_map_aria
  const [, , lang, key] = line.trim().split('|');
  const message = `i18n/${lang}.yaml has no translation for "${key}", which a page uses when drafts are built`;
  console.error(inActions ? `::error title=Draft build::${message}` : `error: ${message}`);
}

if (result.status !== 0) {
  console.error(output);
  console.error(`check-drafts: hugo exited with status ${result.status}`);
  process.exit(1);
}

if (missing.length) {
  console.error(`check-drafts: ${missing.length} missing translation(s).`);
  process.exit(1);
}
console.log('check-drafts: the draft build has no missing translations.');
