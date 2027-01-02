import { globSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parse, stringify } from 'yaml';
import { buildSite, config, expect, languages, pages, test, venue } from './fixtures.mjs';
import {
  checkGamesData,
  checkMarkdown,
  checkScheduleData,
  checkVenueData,
} from '../scripts/check-source.mjs';

test('content has bilingual titles, summaries, unique weights and matching front matter', () => {
  const weights = new Map();
  for (const { route, lang, file, data } of pages) {
    expect(data.title?.trim(), file).toBeTruthy();
    expect(Number.isInteger(data.weight), file).toBe(true);
    if (data.draft !== undefined) expect(typeof data.draft, file).toBe('boolean');
    if (!data.draft) expect((data.description || data.summary)?.trim(), file).toBeTruthy();
    if (lang !== config.defaultContentLanguage) continue;
    const slot = [dirname(route), data.weight].join(':');
    expect(weights.get(slot), `${file} repeats a weight in ${dirname(route)}`).toBeUndefined();
    weights.set(slot, file);
  }

  for (const route of new Set(pages.map((p) => p.route))) {
    const pair = pages.filter((p) => p.route === route);
    expect(pair.map((p) => p.lang).sort(), route).toEqual([...languages].sort());
    for (const key of ['weight', 'date', 'eventDate', 'draft', 'slug']) {
      expect(new Set(pair.map((p) => p.data[key])).size, `${route} translations disagree on ${key}`).toBe(1);
    }
  }

  const keySets = languages.map((lang) => Object.keys(parse(readFileSync(`i18n/${lang}.yaml`, 'utf8'))).sort());
  for (const keys of keySets) expect(keys).toEqual(keySets[0]);

  const sourceCorpus = globSync('{layouts,assets,content}/**/*.{html,js,md}')
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
  const dynamicI18n = /^(transit_mode_|text_size_(decrease|reset|increase)|game_view_on_|games_(free|paid)_heading|countdown_unit_)/;
  const unusedKeys = keySets[0].filter((key) => !dynamicI18n.test(key) && !sourceCorpus.includes(key));
  expect(unusedKeys, 'Unused i18n keys').toEqual([]);
});

test('Markdown checker permits code/autolinks/shortcodes and rejects raw HTML', () => {
  const clean = [
    '---',
    'summary: "<tag>"',
    '---',
    '{{< intro >}}Use `<tag>` or <https://example.com/>.{{< /intro >}}',
    '~~~html',
    '<img>',
    '~~~',
    'A [link]({{< relref "/program" >}}).',
  ].join('\n');
  expect(checkMarkdown('example.md', clean)).toEqual([]);

  for (const bad of [
    '<div\n class="hello">test</div>',
    '<!-- hidden -->',
    '{{< intro >}}<b>raw</b>{{< /intro >}}',
    '{{% block %}}\n<i>raw</i>\n{{% /block %}}',
  ]) {
    expect(checkMarkdown('example.md', bad), bad).not.toEqual([]);
  }
});

test('JSON schemas validate games, schedule and venue data contracts', () => {
  const validGame = `
cs2:
  name: "Counter-Strike 2"
  group: "free"
  order: 10
  url: "https://store.steampowered.com/app/730/CounterStrike_2/"
  tournament: "planned"
  lan_server: "planned"
  description:
    hu: "Leiras"
    en: "Description"
  image: "https://cdn.cloudflare.steamstatic.com/steam/apps/730/header.jpg"
  alt:
    hu: "Borito"
    en: "Cover"
`;
  expect(checkGamesData('data/games.yaml', validGame)).toEqual([]);
  expect(
    checkGamesData(
      'data/games.yaml',
      validGame.replace('https://store.steampowered.com/app/730/CounterStrike_2/', 'https://steamcommunity.com/app/730'),
    ),
  ).toHaveLength(1);
  expect(checkGamesData('data/games.yaml', validGame + validGame.replace('cs2:', 'tf2:'))).toHaveLength(1);
  expect(checkGamesData('data/games.yaml', validGame.replace('Cover', '   '))).toHaveLength(1);
  expect(checkGamesData('data/games.yaml', validGame.replace('Leiras', '   '))).toHaveLength(1);

  const entry = { time: '20:00', game: 'cs2', title: { hu: 'A', en: 'B' } };
  const checkEntry = (item) => checkScheduleData('data/schedule.yaml', stringify({ entries: [item] }), { cs2: {} });
  expect(checkEntry(entry)).toEqual([]);
  expect(checkEntry({ ...entry, game: 'unknown' })).toHaveLength(1);
  expect(checkEntry({ ...entry, title: { hu: '   ', en: 'B' } })).toHaveLength(1);

  expect(checkVenueData('data/venue.yaml', 'name: "Only name"\n')).not.toEqual([]);
  const withoutWaze = structuredClone(venue);
  delete withoutWaze.maps.waze;
  expect(checkVenueData('data/venue.yaml', stringify(withoutWaze))).toEqual([]);
  const blankEntrance = { ...venue, entrance: { ...venue.entrance, en: '   ' } };
  expect(checkVenueData('data/venue.yaml', stringify(blankEntrance))).toHaveLength(1);
  const incompleteNote = { ...venue, transitNote: { hu: 'A' } };
  expect(checkVenueData('data/venue.yaml', stringify(incompleteNote))).toHaveLength(1);
});

// /vendor/ is cached as immutable, so a new package version needs a new path.
test('vendor paths match the exact package versions they publish', () => {
  const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
  const published = new Set();
  for (const { source, target } of config.module.mounts) {
    const match = target.match(/^(?:static|assets)\/vendor\/(.+)$/);
    if (!match) continue;
    const name = source.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)[1];
    const { version } = JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'));
    expect(dependencies[name], `package.json must pin ${name} exactly`).toBe(version);
    expect(target.endsWith(`-${version}`), `hugo.yaml must mount ${name} ${version}, not ${target}`).toBe(true);
    published.add(match[1]);
  }
  expect(published.size).toBeGreaterThan(0);

  for (const file of globSync('{layouts,assets}/**/*.{html,css,js}')) {
    for (const [, directory] of readFileSync(file, 'utf8').matchAll(/vendor\/([^/"'\s]+)\//g)) {
      expect([...published], `${file} links to /vendor/${directory}/`).toContain(directory);
    }
  }
});

for (const [description, append, failure] of [
  ['empty gallery', '{{< cag/gallery >}}  \n {{< /cag/gallery >}}', /gallery.*image/i],
  ['missing alt text', '{{< cag/image "favicon.ico" >}}', /has no alt text/],
  ['empty Markdown alt text', '![](img/new_logo_long.svg)', /alt text/],
  ['missing Markdown image', '![Missing](missing-image.png)', /missing-image/],
  ['missing countdown deadline', '{{< countdown >}}', /countdown.*target/],
  ['invalid callout variant', '{{< callout variant="oops" >}}Hi{{< /callout >}}', /invalid variant/i],
]) {
  test(`Hugo build rejects ${description}`, ({}, info) => {
    buildSite(info.outputPath(''), { append, failure });
  });
}

test('Hugo build rejects enabled social channel without URL', ({}, info) => {
  for (const url of ['', '   ']) {
    buildSite(info.outputPath(''), {
      cag: { social_channels: { kick: { enabled: true, url } } },
      failure: /Kick.*URL/i,
    });
  }
});
