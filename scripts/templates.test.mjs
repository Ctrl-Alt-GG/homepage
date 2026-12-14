// Run after the CSS build. Keep all test configuration and content outside the site.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

function render(t, { content, channels, failure }) {
  const root = mkdtempSync(join(tmpdir(), 'cag-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const args = ['--destination', join(root, 'site')];
  if (channels) {
    const config = join(root, 'channels.json');
    writeFileSync(config, JSON.stringify({ params: { cag: { social_channels: channels } } }));
    args.push('--config', `hugo.yaml,${config}`);
  }
  if (content) {
    const dir = join(root, 'content');
    cpSync('content', dir, { recursive: true });
    appendFileSync(join(dir, '_index.en.md'), '\n\n' + content);
    args.push('--contentDir', dir);
  }
  const build = spawnSync('hugo', args, { encoding: 'utf8' });
  if (build.error) throw build.error;
  const output = build.stdout + build.stderr;
  if (failure) {
    assert.notEqual(build.status, 0, 'Invalid input passed the build');
    assert.match(output, failure);
    return;
  }
  assert.equal(build.status, 0, output);
  return readFileSync(join(root, 'site/en/index.html'), 'utf8');
}

test('enabled channels need a destination', (t) => {
  for (const url of ['', '   ']) {
    render(t, { channels: { kick: { enabled: true, url } }, failure: /Kick.*URL/i });
  }
});

test('cards and footer use the same channel order and switches', (t) => {
  const platforms = ['youtube', 'twitch', 'kick', 'facebook', 'discord', 'x', 'steam'];
  for (const active of [platforms, [], ['kick', 'x']]) {
    const channels = Object.fromEntries(platforms.map((key) => [key, {
      enabled: active.includes(key), url: `https://${key}.example/`,
    }]));
    const html = render(t, { channels });
    const [page, footer] = html.split('<footer');
    for (const surface of [page, footer]) {
      const links = [...surface.matchAll(/href="https:\/\/(\w+)\.example\/"/g)];
      assert.deepEqual(links.map((match) => match[1]), active);
    }
  }
});

test('galleries keep their own slots, optional dimensions and source overrides', (t) => {
  const html = render(t, { content: `
{{< cag/gallery >}}
{{< cag/image src="gamingroom.webp" alt="first" process="crop 300x400" sizes="123px" >}}
{{< cag/image src="gamingroom.webp" alt="second" srcset="/a.webp 320w" >}}
{{< /cag/gallery >}}

{{< cag/gallery >}}
{{< cag/image src="img/new_logo_long.svg" alt="vector" >}}
{{< cag/image src="gamingroom.webp" alt="third" process="fill 300x400 q80 Center" >}}
{{< cag/image src="favicon-16x16.png" alt="static" >}}
{{< cag/image src="gamingroom.webp" alt="fourth" sizes="123px" srcset="/b.webp 480w" >}}
{{< /cag/gallery >}}

{{< cag/gallery >}}
{{< cag/image src="gamingroom.webp" alt="last" process="resize 450x450" >}}
{{< /cag/gallery >}}
` });
  const galleries = html.split('<div data-cag-gallery ').slice(1);
  const spans = galleries.map((part) =>
    [...part.matchAll(/md:col-span-(\d+)/g)].map((match) => Number(match[1])));
  assert.deepEqual(spans, [[3, 9], [6, 3, 6, 9], [4]]);
  const photos = galleries.flatMap((part) => part.match(/<img [^>]+>/g));
  assert.equal(photos.length, 7);
  assert.match(photos[0], /sizes="\(min-width: 1280px\) 287px,/);
  assert.doesNotMatch(photos[0], /srcset=/);
  assert.match(photos[1], /srcset="\/a.webp 320w"/);
  assert.doesNotMatch(photos[1], /sizes=/);
  for (const i of [2, 3, 4]) assert.doesNotMatch(photos[i], /sizes=|srcset=/);
  assert.match(photos[5], /sizes="\(min-width: 1280px\) 885px,/);
  assert.match(photos[5], /srcset="\/b.webp 480w"/);
  assert.match(photos[6], /srcset="[^"]+ 320w"/);
});

test('an empty gallery fails even with whitespace', (t) => {
  render(t, { content: '{{< cag/gallery >}}  \n {{< /cag/gallery >}}', failure: /gallery.*image/i });
});

test('standalone images keep explicit hints and a resource still needs alt text', (t) => {
  const html = render(t, { content: `
{{< cag/image src="gamingroom.webp" alt="standalone" sizes="123px" srcset="/a.webp 320w" title="Title" >}}
` });
  const image = html.match(/<img [^>]*alt="standalone"[^>]*>/)[0];
  assert.match(image, /sizes="123px"/);
  assert.match(image, /srcset="\/a.webp 320w"/);
  assert.match(image, /title="Title"/);
  render(t, { content: '{{< cag/image "favicon-16x16.png" >}}', failure: /has no alt text/ });
});
