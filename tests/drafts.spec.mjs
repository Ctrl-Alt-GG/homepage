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

const draftPages = pages.filter(({ data }) => data.draft);

for (const entry of draftPages) {
  test(`draft route ${entry.path} renders components, local assets and passes accessibility`, async ({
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
      await expect(page.locator('[data-cag-venue-map]')).toHaveCount(1);
      await expect(page.locator('.cag-parking-sides')).toHaveCount(1);
      await expect(page.locator('.cag-transport-item')).toHaveCount(venue.transit.length);
      await expect(page.locator('.cag-map-links a')).toHaveCount(3);
      await page.locator('[data-cag-polaroid] a').click();
      await activePhoto(page);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }

    if (entry.route === 'schedule') {
      await expect(page.locator('.cag-timeline__item')).toHaveCount(schedule.entries.length);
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
