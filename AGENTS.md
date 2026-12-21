# Ctrl-Alt-GG homepage

This repository owns the public [Ctrl-Alt-GG](https://www.ctrl-alt-gg.hu/) site. Hungarian is the default language (`hu`) and English uses British spelling (`en-gb`). Leave the invitation policy and existing prose alone unless a task specifically updates them.

## Local commands

- Node `24+` (`.nvmrc`) and Hugo `0.172.3` (`.devcontainer/devcontainer.json` and CI). Hugo invokes the Tailwind v4 CLI directly.
- `npm run dev` serves the site (`npm run dev -- --buildDrafts` includes unpublished sections such as `/location/` and `/schedule/`).
- `bash scripts/check.sh` (`npm run check:all`) builds `public/`, validates source and YAML schemas, and runs the full Playwright test suite across desktop, mobile no-JS, drafts, and component fixtures.

## Conventions

- **Bilingual parity**: Write Hungarian first. Match filenames, `weight`, `date`, `eventDate`, and `draft` across `.md` and `.en.md` pairs. Every published page requires a `summary` or `description` (`<= 160` characters).
- **Templates over shortcodes**: Page-level structure lives in `layouts/home.html` and `layouts/<section>/section.html`, backed by `data/*.yaml` (`games.yaml`, `schedule.yaml`, `venue.yaml`) and validated by `schemas/*.schema.json`. Keep Markdown free of raw HTML; reserve shortcodes (`layouts/_shortcodes/`) for reusable inline content blocks (`callout`, `card`, `features`, `intro`, `countdown`, `cag/email`, `cag/image`, `cag/gallery`, `cag/polaroid`).
- **Typography**: Use straight ASCII quotes (`'`, `"`), plain hyphens (`-`) for ranges, and three periods (`...`); avoid em/en dashes and curly quotes in source files (`node scripts/check-source.mjs` checks this).
- **Assets & privacy**: Never commit downloadable game covers; Hugo fetches and fingerprints local WebP derivatives at build time. Keep original recap photos out of `public/` (`publishResources: false`) and provide `alt` text in both languages.
- **Accessibility & feature flags**: Keep the header contrast, theme, text-size, and language controls accessible by keyboard and screen reader. Respect `params.cag.*` flags; disabled features emit no markup or JS, and inline countdowns stay independent of the global countdown bar.
- **Deployment**: Only edit source files (never commit `public/`, `resources/`, or Playwright output). Edit `.github/workflows/` only for workflow tasks, preserve Azure Static Web Apps deployment settings and secret names, and keep HTTP security headers and 404 handling aligned between `static/staticwebapp.config.json` and `nginx/default.conf`.

## Detailed guides

- [Bilingual content and recaps](.github/instructions/content-bilingual.instructions.md)
- [Hugo templates, assets and Tailwind CSS](.github/instructions/hugo-and-css.instructions.md)
