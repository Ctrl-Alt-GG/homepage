# Copilot instructions

The canonical guide for this repo is [`AGENTS.md`](../AGENTS.md). Read it first;
this file only lists always-true invariants so Copilot Chat never breaks them.

## Stack

Hugo (extended) + Tailwind CSS v4 + Node.js, deployed to Azure Static Web Apps.
Do **not** hard-code versions. Read `.nvmrc`, `engines` in `package.json`, and
the "Install Hugo" step of `.github/workflows/azure-static-web-apps-*.yml`.

## Non-negotiables

- Run Tailwind before Hugo. Use `npm run build` / `npm run dev`; never run
  `hugo` without first running `npm run build:css`.
- Never commit generated artefacts: `public/`, `resources/`, `assets/css/compiled/`,
  `.hugo_build.lock`, `hugo_stats.json`. All in `.gitignore`.
- Bilingual parity: every `content/**/<slug>.md` (Hungarian) has a matching
  `<slug>.en.md`. `weight`, `draft`, `date`, and slugs stay in sync; only
  `title`, `summary`, and `description` are translated.
- Respect the `params.cag.*` flags in `hugo.yaml` (`countdown.enabled`,
  `site.external_link_new_tab`, `pages.disable_auto_schema`, etc.). A feature
  disabled at the site level must not render unconditionally in a template.
- Shortcode API stability: parameter names under `layouts/shortcodes/**` are
  a public contract that existing content relies on. Extend rather than
  rename.
- Tailwind v4, utility classes only: no stylesheet rules, `@apply` or
  inline styles. `assets/css/main.css` holds only `@import "tailwindcss"`,
  `@custom-variant`, `@font-face` and `@theme`; never touch
  `assets/css/compiled/**`.
- Semantic class prefix `cag-*` on shortcode roots is an identifier; keep
  existing ones.
- User-facing strings go through `{{ i18n "key" }}`, with the key added to
  **both** `i18n/hu.yaml` and `i18n/en.yaml`.
- Images in content go through the `cag/image` shortcode, not raw `<img>`.
- `npm run check` (after a production build) and `npm run check:drafts`
  must pass; CI runs both before anything is deployed.
- Prose must read like a native speaker wrote it, and must never contain
  em dashes, en dashes, ellipsis characters, or curly quotes. Use commas,
  colons, or a second sentence instead. Full rules in
  `.github/instructions/prose-style.instructions.md`.

## Scope-specific rules

Path-scoped guidance lives in `.github/instructions/*.instructions.md`;
Copilot auto-applies the right file via its `applyTo` glob. Reusable
scaffolds live in `.github/skills/` under `new-section`, `new-shortcode` and
`new-game-entry`, next to `verify`, which checks a change by building the
site and looking at it. `bash scripts/check.sh` runs every check CI runs.
