# AGENTS.md: Ctrl-Alt-GG homepage

The marketing and information site of the Ctrl-Alt-GG LAN community, live at
<https://www.ctrl-alt-gg.hu/>: Hugo and Tailwind CSS v4 on Azure Static Web
Apps. Hungarian (`hu`) is the default language, English (`en`) the second.
This file is for every coding agent and holds what the code does not tell
you; `README.md` is the introduction for people.

## Commands

```bash
npm ci                  # install the locked dependencies
npm run dev             # hugo server on http://localhost:1313/
bash scripts/check.sh   # everything CI checks, then a list of what failed (npm run check:all)
```

One piece at a time:

- `npm run build`: Hugo, which also runs the Tailwind CLI for the stylesheet.
- `npm run check`: the rendered site in `public/` after a production build
  (`hugo --environment production --minify`), plus the source rules.
- `node scripts/check-source.mjs <file>...`: only the source rules, for the
  files given, with no build. Claude Code runs it after every edit.
- `npm run check:drafts`: builds the drafts in memory and fails on a
  missing translation.
- `node --test scripts/templates.test.mjs`: template behaviour.

Versions are pinned in `.nvmrc`, `engines` in `package.json` and the
"Install Hugo" step of `.github/workflows/azure-static-web-apps-*.yml`. Read
them there instead of copying them into docs or code. Hugo starts the
Tailwind CLI under Node's permission model, so Node 20 fails the build with
`bad option: --permission`.

## What the checks catch

The build fails when a game cover cannot be fetched or an image has no alt
text. `npm run check` fails on a broken local link or image, an image from
another host, a missing 404 page, a page missing from one language, a draft
in the artifact, a page without its own description or share image, raw
HTML in content Markdown, a character the prose rules ban, and styling
outside Tailwind. The checks record decisions the maintainers made, so fix
the cause; if a check itself looks wrong, say so instead of editing it.

## What the code does not tell you

- A push to `main` deploys the live site and publishes the OCI image to
  GHCR. Pull requests from branches of this repository get an Azure preview;
  fork and Dependabot PRs get the build and checks only. `app_location`,
  `api_location`, `output_location` and the token's secret name have to
  match the Azure side, so leave them alone.
- Every page exists as `<slug>.md` (Hungarian) and `<slug>.en.md`
  (English), with the same `weight`, `draft`, `date` and slug, because Hugo
  pairs translations by file name. Write the Hungarian first.
- A page's `summary` (or `description`) is its search snippet and its Open
  Graph and Twitter description (`layouts/_partials/func/page-description.html`):
  one sentence, at most 160 characters, its own on every page.
- Alt text describes what is visible in the image and lives with the image,
  not in `i18n/`: in the page's front matter, in each language file, or in
  `data/games.yaml`.
- Game covers are fetched at build time and never committed; the repository
  keeps only what nobody can fetch for us. A new cover URL has to answer a
  non-browser client, because Hugo is one.
- `params.cag.*` in `hugo.yaml` holds site-wide switches. A feature switched
  off there must not render from any template.
- The shortcodes are the authoring API the content is written in, so keep
  existing parameter names working. Content Markdown holds no HTML, not even
  inside a shortcode's body: markup belongs in a template, where it is
  reviewed once and reused.
- Gallery images and the polaroid are real links to the full-size file,
  which `assets/js/cag-gallery.js` opens in a `<dialog>`; as links they work
  from the keyboard and without JavaScript.
- Styling is Tailwind utility classes in templates and scripts, and
  `assets/css/main.css` holds only Tailwind setup, so an element's look is
  read in one place. Colours come from the `@theme` tokens.
- User-facing strings in templates go through `{{ i18n "key" }}`, with the
  key in both `i18n/hu.yaml` and `i18n/en.yaml`.
- Unknown URLs get the 404 page with a 404 status from both hosts: Azure
  through `static/staticwebapp.config.json`, the image's nginx through
  `nginx/default.conf`. Keep the two in step.
- `public/` and `resources/` are build output that the next build
  overwrites; they are never committed. Edit
  `.github/workflows/` only when the workflow is the task, since it deploys.
- Prose reads like a native speaker wrote it, in page copy, `i18n/` strings,
  comments, docs and commit messages alike, and never contains em or en
  dashes, ellipsis characters or curly quotes, which mark text as
  machine-written.

## Where the details are

The rules for each part of the repository are in
`.github/instructions/*.instructions.md`. Copilot applies them through
`applyTo`, Claude Code loads them through the `.claude/rules/github` link
when it opens a matching file, and other agents should read the one for the
files they change:

| Files | Rules |
|---|---|
| `content/**` | `content-bilingual` |
| `layouts/**` | `hugo-templates`, `shortcode-authoring` |
| `assets/css/**` | `tailwind-css` |
| `data/**` | `data-files` |
| `.github/workflows/**` | `github-workflows` |
| copy, comments and docs anywhere | `prose-style` |

`.github/skills/` holds `verify`, which checks a change by building the site
and looking at it, and the `new-section`, `new-shortcode` and
`new-game-entry` scaffolds. `.claude/skills/` links to them.
