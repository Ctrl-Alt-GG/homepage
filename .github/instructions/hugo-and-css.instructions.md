---
description: Conventions for Hugo templates, shortcodes, icons, data schemas, and Tailwind v4 CSS
applyTo: 'layouts/**/*.html, assets/**/*.{css,js}, data/**/*.yaml, schemas/**/*.json'
paths:
  - "layouts/**/*.html"
  - "assets/**/*.css"
  - "assets/**/*.js"
  - "data/**/*.yaml"
  - "schemas/**/*.json"
---

# Hugo, assets and styling

## Templates and shortcodes

- `layouts/baseof.html` wraps every page; `layouts/all.html` renders regular pages and sections; `layouts/404.html` renders bilingual not-found pages.
- Reuse existing shortcodes (`features`, `card`, `callout`, `cag/image`, `cag/gallery`) before creating a new shortcode. Prefer standard Markdown headings and paragraphs where no custom layout wrapper is needed.
- Pipe every processed image resource (`.Fill`, `.Resize`, `.Fit`, `.Process`) through `fingerprint` so CDN and nginx immutable caching applies.
- Render UI icons from `lucide-static` and brand icons from `simple-icons` through `{{ partial "icon.html" (dict "name" "gamepad-2" "class" "size-5") }}` or `"name" "brands/steam"`. Keep bespoke brand marks (such as `care.svg`) optimized in `assets/icons/`.
- All user-facing UI labels belong in both `i18n/hu.yaml` and `i18n/en.yaml`.
- Respect `params.cag.*` switches (`countdown.enabled`, `social_channels`, `site.external_link_new_tab`). Disabled features emit no markup or JS.

## Data and remote covers

- `data/games.yaml` is validated against `schemas/games.schema.json` via Ajv in `scripts/check-source.mjs`. Keep the schema and YAML in sync.
- Resolve game covers exclusively through `layouts/_partials/game-image.html` (`resources.GetRemote` + WebP `.Fill` + `fingerprint`). Never emit third-party image URLs to the browser.

## Tailwind CSS v4 and client scripts

- `assets/css/main.css` defines `@theme` semantic tokens (`bg-surface`, `text-on-surface`, `bg-surface-card`, `border-border`, `text-link`, `text-muted`). Always use semantic tokens rather than raw palette greys so light, dark, manual high-contrast, and `forced-colors` modes work consistently.
- Third-party runtime directories mounted under `static/vendor/` must include their package version in the target path (`hugo.yaml`) so `immutable` cache headers never cause version skew across releases.
- Prefer native browser primitives (`popover="auto"`, `<details>`, CSS `:has()`) and maintained libraries (`photoswipe`, `maplibre-gl`) over custom DOM/state scripts. Guard optional DOM lookups cleanly.
