import { base, buildSite, createStaticSite, expect, languages, prefix, test } from './fixtures.mjs';

const platforms = ['youtube', 'twitch', 'kick', 'facebook', 'discord', 'x', 'steam'];
for (const active of [platforms, [], ['kick', 'x']]) {
  test(`footer renders enabled social channels in order without duplicating them in main (${active.length})`, async ({ page }, info) => {
    const channels = Object.fromEntries(
      platforms.map((key) => [key, { enabled: active.includes(key), url: `https://${key}.example/` }]),
    );
    const dist = buildSite(info.outputPath(''), { cag: { social_channels: channels } });
    await createStaticSite(dist).attach(page);
    await page.goto(base.href);
    const footerLinks = page.locator('footer a[href$=".example/"]');
    expect(await footerLinks.evaluateAll((items) => items.map((a) => a.hostname.split('.')[0]))).toEqual(active);
    await expect(page.locator('main a[href$=".example/"]')).toHaveCount(0);
  });
}

test('homepage event band holds any mix of paragraphs and lists beside its heading', async ({ page }, info) => {
  const dist = buildSite(info.outputPath(''), {
    frontMatter: `nextEvent:
  heading: "The next event"
  text: |
    A first paragraph.

    A second paragraph.

    - When
    - Where

    A last paragraph that is long enough to push a column out of shape when the layout counts paragraphs.
`,
  });
  await createStaticSite(dist).attach(page);

  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base.href);
    const band = page.locator('.cag-next-event');
    await expect(band).toHaveCount(1);
    const { frame, heading, blocks } = await band.evaluate((section) => {
      const box = (node) => node.getBoundingClientRect().toJSON();
      const title = section.querySelector('h2');
      return {
        frame: box(section),
        heading: box(title),
        blocks: Array.from(title.nextElementSibling.children, box),
      };
    });
    expect(blocks).toHaveLength(4);
    let previous = width < 896 ? heading.bottom : frame.top;
    for (const block of blocks) {
      expect(block.left).toBe(blocks[0].left);
      expect(block.top).toBeGreaterThan(previous);
      expect(block.right).toBeLessThanOrEqual(frame.right);
      expect(block.bottom).toBeLessThan(frame.bottom);
      previous = block.bottom;
    }
    if (width >= 896) expect(blocks[0].left).toBeGreaterThan(heading.right);
  }
});

test('gallery proportional rows, standalone hints, static files and SVGs', async ({ page }, info) => {
  const dist = buildSite(info.outputPath(''), {
    append: `
{{< cag/gallery >}}
{{< cag/image src="gamingroom.webp" alt="first" process="crop 300x400" sizes="123px" >}}
{{< cag/image src="gamingroom.webp" alt="second" srcset="/apple-touch-icon.png 320w" >}}
{{< /cag/gallery >}}

{{< cag/gallery >}}
{{< cag/image src="img/new_logo_long.svg" alt="vector" >}}
{{< cag/image src="gamingroom.webp" alt="third" process="fill 300x400 q80 Center" >}}
{{< cag/image src="favicon.ico" alt="static" >}}
{{< cag/image src="gamingroom.webp" alt="fourth" sizes="123px" srcset="/web-app-manifest-512x512.png 480w" >}}
{{< /cag/gallery >}}

{{< cag/gallery >}}
{{< cag/image src="gamingroom.webp" alt="last" process="resize 450x450" >}}
{{< /cag/gallery >}}

{{< cag/image src="gamingroom.webp" alt="standalone" sizes="123px" srcset="/apple-touch-icon.png 320w" title="Title" >}}

![Vector logo](img/new_logo_long.svg)
`,
  });
  await createStaticSite(dist).attach(page);
  await page.goto(base.href);

  const galleries = page.locator('[data-cag-gallery]');
  const rowCounts = await galleries.evaluateAll((items) =>
    items.map((gallery) => gallery.querySelectorAll('.cag-gallery-row').length),
  );
  expect(rowCounts).toEqual([1, 2, 1]);
  await expect(galleries.nth(2).locator('.cag-gallery-spacer')).toHaveCount(1);

  const photos = await galleries
    .locator('img')
    .evaluateAll((items) => items.map(({ sizes, srcset }) => ({ sizes, srcset })));
  expect(photos[0].sizes).toMatch(/^\(min-width: 1280px\) \d+px/);
  expect(photos[0].srcset).toBe('');
  expect(photos[1]).toEqual({ sizes: '', srcset: '/apple-touch-icon.png 320w' });
  for (const i of [2, 3, 4]) expect(photos[i]).toEqual({ sizes: '', srcset: '' });
  expect(photos[5].sizes).toMatch(/^\(min-width: 1280px\) \d+px/);
  expect(photos[5].srcset).toBe('/web-app-manifest-512x512.png 480w');
  expect(photos[6].srcset).toContain(' 320w');

  const standalone = page.getByAltText('standalone');
  await expect(standalone).toHaveAttribute('sizes', '123px');
  await expect(standalone).toHaveAttribute('srcset', '/apple-touch-icon.png 320w');
  await expect(standalone).toHaveAttribute('title', 'Title');
  await expect(page.getByAltText('Vector logo')).toHaveAttribute('src', /^\/images\/img\/new_logo_long\.[0-9a-f]{64}\.svg$/);

  await page.setViewportSize({ width: 375, height: 812 });
  const single = galleries.nth(2);
  await expect(single.locator('.cag-gallery-spacer')).toBeHidden();
  expect((await single.locator('img').boundingBox()).width).toBeCloseTo((await single.boundingBox()).width, 0);
});

test('global and inline countdown timers run independently with static no-JS fallback', async ({ browser }, info) => {
  const dist = buildSite(info.outputPath(''), {
    cag: { countdown: { enabled: true, target: '2030-07-12T23:59:58+02:00' } },
    append: '{{< countdown target="2030-07-13" >}}',
  });
  const site = createStaticSite(dist);

  for (const lang of languages) {
    for (const javaScriptEnabled of [false, true]) {
      const page = await browser.newPage({ javaScriptEnabled });
      await site.attach(page);
      if (javaScriptEnabled) await page.clock.install({ time: new Date('2030-07-12T21:59:50Z') });
      await page.goto(new URL(prefix(lang), base).href);

      const event = page.locator('[data-countdown]');
      const bar = page.locator('#cag-countdown-bar');
      await expect(event.locator('time')).toHaveAttribute('datetime', '2030-07-13T00:00:00+02:00');

      if (javaScriptEnabled) {
        for (const clock of [bar, event]) await expect(clock).toHaveAttribute('data-cag-countdown', 'running');
        await page.clock.fastForward(8000);
        await expect(bar.locator('[data-countdown-complete]')).toBeVisible();
        await expect(event).toHaveAttribute('data-cag-countdown', 'running');
        await page.clock.fastForward(2000);
        await expect(event.locator('[data-countdown-complete]')).toBeVisible();
      } else {
        for (const clock of [bar, event]) {
          await expect(clock.locator('time')).toBeVisible();
          await expect(clock.locator('[data-countdown-digits]')).toBeHidden();
        }
      }
      await page.close();
    }
  }
});
