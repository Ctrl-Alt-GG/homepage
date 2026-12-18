---
description: Tailwind CSS v4 rules for the site stylesheet source
applyTo: 'assets/css/**/*.css'
# Claude Code reads paths; Copilot reads applyTo.
paths:
  - "assets/css/**/*.css"
---

# Tailwind CSS v4

## Only utilities

The site is styled with Tailwind utility classes in the templates and
scripts, and nothing else. There is no component stylesheet: no selector
rules, no `@apply`, no `@utility`, no `@layer`, and no inline `style`
attributes. Pseudo-elements, descendants, states and data attributes all
have variants (`before:`, `[&_svg]:`, `group-data-[x=y]:`, `open:`,
`backdrop:`, `motion-safe:`); use them. `npm run check` fails on a
stylesheet rule in the CSS source and on a `style` attribute or `<style>`
element in a template (`scripts/check-source.mjs`).

## Entry point

`assets/css/main.css` is the single source file and holds only Tailwind
setup:

- `@import "tailwindcss";`
- the `dark` custom variant;
- the `@font-face` declarations for the self-hosted Inter;
- the `@theme` tokens, including keyframes for `animate-*` utilities.

The compiled output lives under `assets/css/compiled/` and is
**git-ignored**. Never edit compiled files, never commit them.

## Design tokens

- Brand palette: `--color-brand-*` (cross-site red, mirrored across
  `care`, `homepage`, and `spawn`).
- Theme-dependent colours (`--color-surface`, `--color-on-surface`,
  `--color-border`, `--color-link`, `--color-accent`, ...) carry their light
  values in `@theme`. The dark, high-contrast and forced-colours values are
  variant classes on `<html>` in `layouts/_default/baseof.html`.
- Typography: `--font-sans` (Inter-first fallback chain).
- Radius / elevation / motion: `--radius-*`, `--shadow-*`, `--animate-*`.

Don't introduce parallel token systems, ad-hoc hexes in templates, or
`!important` overrides. Add or rename tokens here so all three CAG
properties stay visually coherent.

## Site-wide styling

Rules that apply to the whole page live as classes on `<html>` in
`layouts/_default/baseof.html`: the focus outline, the text-size steps, and
the high-contrast repaint (`data-[theme=contrast]:[&_...]:`). A subtree with
`cag-contrast-keep` is exempt from the repaint. Markdown output carries no
classes, so `layouts/partials/page.html` styles it from the content
container with `[:where(&)_p]:mb-4`-style variants; `:where(&)` keeps each at
the weight of a bare element selector, so a class on the element wins.

## Pitfalls

- An underscore in an arbitrary variant or value is a space. Write a
  literal one as `\_`: `[&_.cag-timeline\_\_note]:opacity-100`.
- Tailwind only generates classes it finds whole in the source. Pick
  between literal class strings (`cond`, a dict of strings); never build a
  class name with `printf`.

## Dark mode

Dark mode is expressed with the `dark:` variant (declared via
`@custom-variant dark (&:where(.dark, .dark *, [data-theme="dark"], [data-theme="dark"] *))`).
Do not add `prefers-color-scheme` media queries alongside it.

## Build

`npm run build:css` runs the CLI once; `npm run dev:css` watches. Both
are wired from `package.json`, so do not invoke the Tailwind binary
directly.
