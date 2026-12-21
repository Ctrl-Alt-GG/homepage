import { base, buildSite, createStaticSite, expect, languages, prefix, test } from './fixtures.mjs';

const platforms = ['youtube', 'twitch', 'kick', 'facebook', 'discord', 'x', 'steam'];
for (const active of [platforms, [], ['kick', 'x']]) {
  test(`home cards and footer render enabled social channels in order (${active.length})`, async ({ page }, info) => {
    const channels = Object.fromEntries(
      platforms.map((key) => [key, { enabled: active.includes(key), url: `https://${key}.example/` }]),
    );
    const dist = buildSite(info.outputPath(''), { cag: { social_channels: channels } });
    await createStaticSite(dist).attach(page);
    await page.goto(base.href);
    for (const area of ['main', 'footer']) {
      const links = page.locator(`${area} a[href$=".example/"]`);
      expect(await links.evaluateAll((items) => items.map((a) => a.hostname.split('.')[0]))).toEqual(active);
    }
  });
}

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
  await expect(page.getByAltText('Vector logo')).toHaveAttribute('src', '/img/new_logo_long.svg');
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
