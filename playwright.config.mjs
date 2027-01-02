import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  preserveOutput: 'failures-only',
  reporter: process.env.GITHUB_ACTIONS ? [['github'], ['dot']] : 'list',
  forbidOnly: Boolean(process.env.CI || process.env.GITHUB_ACTIONS),
  use: {
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  },
  projects: [
    {
      name: 'source',
      testMatch: 'source.spec.mjs',
    },
    {
      name: 'site',
      testMatch: ['pages.spec.mjs', 'interactions.spec.mjs', 'compatibility.spec.mjs', 'responsive.spec.mjs', 'cache.spec.mjs'],
    },
    {
      name: 'mobile-no-js',
      testMatch: 'mobile-no-js.spec.mjs',
      use: {
        viewport: { width: 375, height: 812 },
        hasTouch: true,
        javaScriptEnabled: false,
      },
    },
    {
      name: 'drafts',
      testMatch: 'drafts.spec.mjs',
    },
    {
      name: 'components',
      testMatch: 'components.spec.mjs',
    },
  ],
});
