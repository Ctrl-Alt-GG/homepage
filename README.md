# Ctrl-Alt-GG Homepage

The brand homepage of the [Ctrl-Alt-GG](https://ctrl-alt-gg.hu) LAN community: program, location, FAQ, recap, games, and about. Bilingual (Hungarian / English). Live at <https://www.ctrl-alt-gg.hu/>.

This is the marketing front door: it tells people what Ctrl-Alt-GG is, where it happens, and what they can expect. Content is composed out of a small shortcode library so most updates stay in Markdown.

## Stack

Hugo (extended) + Tailwind CSS v4 + Node.js, deployed to Azure Static Web Apps.

Tool versions and build commands are pinned in the repo, so don't copy them into docs. Read them from:

- `.nvmrc` and `engines.node` in `package.json`: Node.js version
- `scripts` in `package.json`: dev and build commands
- `.github/workflows/`: CI/deployment build environment and command order

## Local development

Use a Node.js version compatible with `.nvmrc` (install with `nvm use`), then run:

```bash
nvm use
npm ci
npm run dev
```

Tailwind runs in watch mode alongside `hugo server`; the site is served at <http://localhost:1313/>.

The build fetches every game cover at build time via `resources.GetRemote` (see `data/games.yaml`), and fails if one cannot be fetched. Hugo caches the downloads, so the first build is the slow one. Both `resources/` and the cache are git-ignored.

## Build

```bash
npm run build
```

Builds the Tailwind stylesheet first, then runs Hugo. Output is written to `public/`. Never run `hugo` directly without `npm run build:css` first; templates reference classes that only exist in the compiled stylesheet.

```bash
npm run check         # checks public/: links, images, 404 page, language parity, drafts, descriptions,
                      # and the source: HTML in content Markdown, banned characters, styling outside Tailwind
npm run check:drafts  # builds the drafts in memory and fails on missing translations
npm run check:all     # the production build, both checks above and the template tests, as one run
```

CI runs the first two after every build, before anything is deployed.

## Project layout

- `content/`: top-level marketing pages and sections (about, location, program, Q&A, recap, stuff). Each user-facing page ships in both `<slug>.md` (Hungarian) and `<slug>.en.md` (English).
- `data/games.yaml`: the games on the Games page and their covers. Each slug has the artwork's source URL (`image`), fetched at build time, and its alt text in both languages; a listed game also has its card's name, description, store link and plans for the next LAN. `{{< game-cards group="free" >}}` renders a group of them, and `schedule-entry` takes a slug for its artwork.
- [`layouts/shortcodes/`](layouts/shortcodes/) contains the templates that define the parameters and inner content for each shortcode.
- `layouts/_default/` and `layouts/partials/`: site-wide templates and reusable fragments (`head/`, `footer/`, `func/`).
- `assets/css/main.css`: Tailwind v4 setup and design tokens only; all styling is utility classes in the templates. The compiled output in `assets/css/compiled/` is git-ignored.
- `i18n/hu.yaml`, `i18n/en.yaml`: per-locale string tables for template-owned strings.
- `static/`: files copied verbatim to the site root.

Site-wide behaviour flags live in `hugo.yaml` under `params.cag.*` (e.g. `countdown.enabled`, `site.external_link_new_tab`, `pages.disable_auto_schema`). Templates must respect them.

## Shortcodes

- Use `intro`, `features`, `card`, `callout`, `care-cta`, `social-channels`, `person` and `faq` for page sections and links. The footer and social cards share the same order. Give every enabled channel a URL in `hugo.yaml`.
- Use `game-cards` for the catalogue and `stuff-columns`, `stuff-bring` and `stuff-skip` for packing advice.
- Use `cag/image` on its own or inside `cag/gallery`. Gallery photos and `cag/polaroid` keep real links so keyboard users can open them and the full-size files remain available without JavaScript.
- The venue page uses `cag/venue-map`, `cag/map-links`, `cag/parking-sides`, `cag/transit-list` and `cag/transit-stop`. The legacy [`maps`](layouts/shortcodes/maps.html) shortcode still embeds a fixed Google map.
- The legacy inline [`countdown`](layouts/shortcodes/countdown.html) takes a `target` date. Configure the separate site-wide bar under `params.cag.countdown`. Leave it disabled between events. When enabled, the bar shows placeholder digits until its script runs.
- `cag/email` takes an address and link text. It builds the mail link on click so the full address stays out of the HTML. This needs JavaScript.

After building the CSS, run `node scripts/templates.test.mjs` to exercise temporary social channel and photo fixtures.

## Schedule timelines

The `schedule` shortcode renders a vertical timeline inside the shared card design, and each row is a `schedule-entry`. Set `type` to `break` or `highlight` to switch a row's accent colour; the default is `play`. Point `game` at a `data/games.yaml` slug to pull in that game's header art.

```markdown
{{< schedule title="Evening programme" >}}
  {{< schedule-entry time="15:30-17:00" title="Easy start" game="minecraft" label="Minecraft" >}}
  {{< schedule-entry time="18:40-19:00" type="break" title="Snack break" note="Grab a drink" >}}
  {{< schedule-entry time="20:00-21:00" type="highlight" title="Tournament kickoff" game="cs2" label="Counter-Strike 2" >}}
{{< /schedule >}}
```

## Contributing and working with AI agents

The canonical contributor guide, for humans and AI agents alike, is [`AGENTS.md`](AGENTS.md). It covers bilingual parity, the shortcode contract, `data/games.yaml` conventions, the Tailwind setup, the prose style rules, and the "do-not-touch" list.

Path-scoped rules for Copilot and other agents live under `.github/instructions/` and are auto-applied by glob. Use the scaffolds for a [new section](.github/skills/new-section/SKILL.md), [new shortcode](.github/skills/new-shortcode/SKILL.md) or [new game entry](.github/skills/new-game-entry/SKILL.md).

When opening a PR, follow [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md). The most important checks are that `npm run build` is clean, no generated artefacts are committed, and bilingual parity is maintained.

## Deployment

Pushes and PRs targeting `main` are built and checked once by the workflow in `.github/workflows/`. The resulting artifact is deployed to Azure Static Web Apps and packaged as an OCI image. Only pull requests from this repository get an Azure preview, because GitHub withholds the deployment token from forks and Dependabot; their builds and checks still run. Default-branch pushes publish `ghcr.io/ctrl-alt-gg/homepage:latest`; pull requests build the image without publishing it. The container serves the site on port `8080` with `nginx/default.conf`, which answers unknown URLs with the site's 404 page, as Azure does.
