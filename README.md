# Ctrl-Alt-GG homepage

[Ctrl-Alt-GG](https://www.ctrl-alt-gg.hu/) is a LAN party among friends. This is the public site in Hungarian and British English. Visitors can browse games, check practical details, and read recaps of previous LANs. [Care](https://care.ctrl-alt-gg.hu/) hosts the technical guides.

## Run locally

Install Node `24` (`.nvmrc`) and Hugo `0.172.3` (matching `.devcontainer/devcontainer.json` and CI). The dev container installs both tools and Playwright's headless Chromium automatically.

```sh
nvm use
npm ci
npx playwright install --with-deps --only-shell chromium
npm run dev
```

Open <http://localhost:1313/> or <http://localhost:1313/en/>. The first build needs internet access to download game covers into Hugo's cache. To preview unpublished draft sections (`/location/`, `/schedule/`), run `npm run dev -- --buildDrafts`.

## Verify a change

Run `bash scripts/check.sh` or `npm run check:all` for the full suite. For a direct `npx playwright test` run, build the production site first with `npm run build`.

| Command | What it does |
|---|---|
| `npm run build` | Writes a clean, minified production build to `public/`. |
| `npm run check` | Validates source files and `schemas/*.schema.json`, then runs Playwright desktop, accessibility (`axe-core`), and mobile no-JS tests against `public/`. |
| `npm run check:drafts` | Builds with drafts in an isolated directory. Tests Location and Schedule even after publication, plus any other drafts. |
| `npm test` | Runs Playwright source/schema/template contract tests and isolated Hugo component fixtures. |
| `npm run check:covers` | Probes and decodes every upstream game cover URL in parallel without using Hugo's cache. |

## Project layout

- `content/` - Bilingual Markdown pages (`_index.md` / `_index.en.md`) and recap episode bundles (`content/recap/<episode>/`).
- `data/` & `schemas/` - Structured data for [games.yaml](data/games.yaml), [schedule.yaml](data/schedule.yaml), and [venue.yaml](data/venue.yaml), validated via Ajv against JSON Schemas.
- `layouts/` - Hugo page/section layouts (`home.html`, `program/`, `recap/`, `location/`, `schedule/`), partials (`_partials/`), and inline shortcodes (`_shortcodes/`).
- `assets/` - Tailwind CSS v4 tokens and styles in [main.css](assets/css/main.css), client scripts (`js/`), and brand/pictogram icons. UI icons come from `lucide-static` and brand icons from `simple-icons`.
- `tests/` - Playwright test suite organized into `source`, `site`, `mobile-no-js`, `drafts`, and `components` projects ([playwright.config.mjs](playwright.config.mjs)).

See [AGENTS.md](AGENTS.md) for contributor and agent conventions.

## Container & deployment

CI builds `public/` once, verifies it with Playwright, deploys to Azure Static Web Apps, and packages the same artifact into `nginxinc/nginx-unprivileged:1` on port `8080` for GHCR.

Azure and nginx serve pages, feeds, manifests and other stable URLs with `Cache-Control: no-cache` so clients revalidate them on the next request. CSS, JavaScript, processed images and linked icons get new URLs when their bytes change. Only fingerprinted files in `/css/`, `/js/`, `/images/` and `/icons/`, and versioned packages in `/vendor/`, are cached for a year. Keep unversioned files outside these directories. The production tests check the cache rules against the built files.

To test the production container locally after `npm run build`:

```sh
docker build -t cag-homepage .
docker run --rm -p 8080:8080 cag-homepage
```
