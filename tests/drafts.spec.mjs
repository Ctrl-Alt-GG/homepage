import {
  activePhoto,
  auditAccessibility,
  base,
  checkLocalReferences,
  expect,
  inspectDOM,
  pages,
  schedule,
  test,
  venue,
} from './fixtures.mjs';

// Keep checking both event sections when they go live, even if no drafts remain.
const previewPages = pages.filter(({ data, route }) => data.draft || route === 'location' || route === 'schedule');

for (const entry of previewPages) {
  test(`preview route ${entry.path} renders components, local assets and passes accessibility`, async ({
    page,
    draftSite,
  }) => {
    await draftSite.attach(page);
    const url = new URL(entry.path, base);
    const response = await page.goto(url.href);
    expect(response.status()).toBe(200);

    await page.locator('img').evaluateAll(async (imgs) => {
      for (const img of imgs) img.loading = 'eager';
      await Promise.all(imgs.map((img) => img.decode()));
    });

    const dom = await page.evaluate(inspectDOM);
    expect(dom.overflow, `Horizontal overflow at ${entry.path}`).toBe(false);
    checkLocalReferences(draftSite, url, dom);

    if (entry.route === 'location') {
      const map = page.locator('[data-cag-venue-map]');
      await expect(map).toHaveAttribute('data-venue', venue.name);
      await expect(page.locator('.cag-venue-map__address strong')).toHaveText(venue.address);
      const entrance = await page.locator('.cag-location-intro-body .cag-callout').innerText();
      await expect(map).toHaveAttribute('data-entrance', entrance);
      await expect(page.locator('.cag-parking-sides')).toHaveCount(1);
      await expect(page.locator('.cag-transport-item')).toHaveCount(venue.transit.length);
      const mapLinks = await page.locator('.cag-map-links a')
        .evaluateAll((links) => links.map((a) => a.getAttribute('href')));
      expect(mapLinks.sort()).toEqual(Object.values(venue.maps).sort());
      await page.locator('[data-cag-polaroid] a').click();
      await activePhoto(page);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }

    if (entry.route === 'schedule') {
      const titles = schedule.entries.map(({ title }) => title[entry.lang]);
      await expect(page.locator('.cag-timeline__title')).toHaveText(titles);
    }

    await auditAccessibility(page);
    await page.evaluate(async () => {
      document.documentElement.dataset.theme = 'dark';
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => {})),
      );
    });
    await auditAccessibility(page);
  });
}
