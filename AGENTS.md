# AGENTS.md: Ctrl-Alt-GG Homepage

> Canonical guide for AI coding agents (GitHub Copilot, Cursor, Codex, Claude, etc.)
> working on this repository. Editors, humans, and automation should all read this first.
> See `README.md` for the human-facing pointer.

## 1. What this repo is

The **brand homepage** of the Ctrl-Alt-GG LAN community, the main marketing
and info site (program, location, FAQ, recap, gaming stuff, about us). Built
with Hugo + Tailwind CSS v4, deployed to Azure Static Web Apps. Live at
<https://www.ctrl-alt-gg.hu/>.

Bilingual: Hungarian (`hu`) is the default, English (`en`) is secondary. The
site also renders rich marketing sections via a shortcode library and pulls
game metadata from a YAML data file.

## 2. Source of truth for the stack

Do not hard-code versions or commands in docs or code. Read them from:

| Fact | Pinned in |
|---|---|
| Node.js version | `.nvmrc` and `engines.node` in `package.json` |
| Hugo version floor | `.github/workflows/azure-static-web-apps-*.yml` |
| Dev / build commands | `scripts` in `package.json` |
| Deploy pipelines | `.github/workflows/azure-static-web-apps-*.yml` |
| Site languages, params, flags | `hugo.yaml` (`[languages]`, `params.cag.*`) |
| Game covers: source, alt text, crop | `data/games.yaml` (fetched at build time) |
| Rendered-site and draft checks | `scripts/check-site.mjs`, `scripts/check-drafts.mjs` |
| Web server of the OCI image | `nginx/default.conf` |
| Ignored / generated paths | `.gitignore` |

If a change would contradict any of these, update the pinned source.

## 3. Repository shape (conventions, not inventory)

- `content/`: top-level marketing pages and sections (about, location,
  program, Q&A, recap, stuff). Each human-facing page ships in both
  `<slug>.md` (Hungarian) and `<slug>.en.md` (English).
- `data/`: structured data consumed by templates (`games.yaml` keys are
  slugs; each entry holds the cover's source URL and its alt text).
- `layouts/_default/`: site-wide templates (`baseof`, `list`, `single`).
- `layouts/partials/`: reusable template fragments. Nested folders group
  related partials (`head/`, `footer/`, `func/` for partials that return data).
- `layouts/shortcodes/`: the marketing component library
  (`intro`, `features`, `card`, `faq`, `countdown`, `maps`, `person`,
  `stuff-*`, `cag/image`, `cag/gallery`, `cag/email`). Content authors
  compose pages out of these.
- `assets/css/`: Tailwind source; `assets/css/compiled/` is **git-ignored** (generated during build).
- `assets/img/`, `assets/js/`: small hand-authored static assets. Don't
  commit binaries the build can fetch from elsewhere (game covers are
  fetched from `data/games.yaml`); SVGs are fine.
- `scripts/`: the checks CI runs after the build (`npm run check`,
  `npm run check:drafts`).
- `nginx/`: the web server config baked into the OCI image.
- `i18n/`: per-locale string tables (`<lang>.yaml`).
- `static/`: files copied verbatim to the site root.
- `public/`, `resources/`: build output. **Never commit.**

Discover actual files via the filesystem; the names above describe roles,
not a pinned inventory.

## 4. Running the project

```bash
nvm use              # honours .nvmrc (Node 24 LTS)
npm ci               # install locked deps
npm run dev          # Tailwind --watch + hugo server
npm run build        # production build (build:css then build:hugo)
npm run check        # check public/ after a production build
npm run check:drafts # build drafts in memory, fail on missing translations
```

The build fetches every game cover listed in `data/games.yaml` via
`resources.GetRemote` and fails if one cannot be fetched, so a dead source
stops the deploy rather than shipping a broken card. Hugo caches the
downloads (outside the repo), so later local builds are fast.

`npm run check` expects a production build in `public/` (the CI command is
`hugo --environment production --minify`). It fails on broken local links
and images, third-party images, a missing 404 page, pages missing from one
language, drafts in the artifact, pages without their own description
or share image, and raw HTML in any Markdown file under `content/`.

## 5. Content invariants

- Every user-facing page exists in both locales: `<slug>.md` (Hungarian)
  and `<slug>.en.md` (English). `_index.md` / `_index.en.md` for sections.
- `weight`, `draft`, `date`, slugs stay identical across the pair; only
  `title`, `summary`, and `description` are translated.
- Every published page has its own `summary` (or `description`): one
  sentence, at most 160 characters. It is the page's search snippet and its
  Open Graph and Twitter description (`layouts/partials/func/page-description.html`).
- `images` in front matter names the share image: a resource of the page
  (`"2026-12.jpg"`) or of another bundle (`"recap/third-episode/2026-16.jpg"`).
  Pages without one share the homepage's. The image's `params.alt` becomes
  `og:image:alt`, so it needs one in each language.
- The `params.cag.*` tree in `hugo.yaml` encodes site-wide behaviour flags
  (`cag.countdown.enabled`, `cag.site.external_link_new_tab`, and so on).
  Respect them when writing templates: a feature that is disabled at the
  site level must not render unconditionally in a partial.
- Don't set page-level `url` / `slug` / `aliases` unless you are
  intentionally diverging from Hugo's defaults.
- Prose must read like a native speaker wrote it and must never contain
  em dashes, en dashes, ellipsis characters, or curly quotes. Full rules
  in `.github/instructions/prose-style.instructions.md`; they apply to
  page copy, `i18n/` strings, code comments, docs, and commit messages
  alike.
- Content Markdown holds no HTML, not even a `<strong>` or an `<a>` inside
  a shortcode's body: every shortcode that takes text renders it as
  Markdown, and any other markup belongs in a shortcode template.
  `npm run check` fails on it.

## 6. Shortcode contracts

The shortcode library is the **public authoring API**. When touching or
adding shortcodes, preserve the calling shape so existing content keeps
working.

General rules:

- Parameters that an author passes should be **named**
  (`{{< features heading="..." >}}`), not positional.
- `{{ .Inner }}` may or may not be Markdown. Decide per-shortcode and
  document the expectation in a leading comment. When in doubt, prefer
  `{{ .Inner | .Page.RenderString }}` (keeps Hugo's Markdown settings)
  over raw `{{ .Inner | markdownify }}`.
- Never inline brand colours; use the `@theme` tokens in
  `assets/css/main.css`.
- Images should go through `cag/image` (it handles WebP/responsive sizes).
  Don't hand-write `<img>` tags in content.
- Inside `cag/gallery`, each `cag/image` becomes a link to its full-size
  file, opened by `assets/js/cag-gallery.js` in a modal `<dialog>`; the
  polaroid works the same way. Keep these triggers real links: that is what
  makes them reachable with the keyboard and usable without JavaScript.
- Every image needs alt text describing what is actually visible in it, for
  readers who cannot see it. It is **not** an i18n string: it belongs with
  the image. Game covers carry theirs in `data/games.yaml` under `alt`;
  page-bundle images carry theirs in the owning page's front matter under
  `resources` as `params.alt`, which means each language file holds its own
  wording. `cag/image` and `cag/polaroid` fail the build on an image with no
  description, so the site cannot regress here.

## 7. Data files

- `data/games.yaml` maps a slug to `image` (where the artwork comes from)
  and `alt` (one description per site language). A game on the Games page
  also carries its card there (`name`, `group`, `order`, `url`,
  `tournament`, `lan_server`, `description`; the file's header explains
  each), and `{{< game-cards group="free" >}}` renders one group of them.
  `schedule-entry` takes the slug for its artwork (`game="factorio"`).
  Add the entry here **first**, then reference it.
- Every entry needs a non-empty `alt.hu` and `alt.en`. `game-image.html`
  aborts the build otherwise, on purpose: an undescribed image is a bug.
- Covers are not committed. The build fetches each `image` and fails when
  it cannot (an error, a 404, or something that is not an image), naming
  the slug and the URL. Pages only reference the processed copy on this
  site; a third-party URL is never hot-linked.
- Prefer permanent URLs on the publisher's own CDN (Steam store headers,
  the Microsoft Store catalog) that answer plain HTTP clients. Verify a new
  source with a non-browser client before committing it: some sites, such
  as minecraft.net, reset anything that is not a browser.
- `anchor` (optional) picks where the 460x215 card crop comes from (`Top`,
  `Bottom`, ...) when Hugo's default Smart crop would cut off a logo.
- Keep entries grouped and commented by provenance (Steam store art /
  official stores and sites / copies on third-party sites) the way the
  file already does. Stable ordering matters only for human reviewers;
  templates do not rely on it.

## 8. Templating conventions

- Start non-trivial templates with `{{ $page := . }}` and work off `$page`.
- Read parameters with `.Param "cag.site.color"` so values cascade site to
  section to page.
- Pipe user content through `markdownify | plainify | htmlUnescape` before
  it enters HTML attributes.
- Render icons via the `icon.html` partial; do not inline SVG paths.
- All user-facing strings go through `{{ i18n "key" }}` with the key in
  **both** `i18n/hu.yaml` and `i18n/en.yaml`.

## 9. Styling (Tailwind CSS v4)

- Styling is Tailwind utility classes in templates and scripts, and nothing
  else: no stylesheet rules, `@apply`, `@utility`, `@layer` or inline
  `style`. Full rules in `.github/instructions/tailwind-css.instructions.md`.
- `assets/css/main.css` holds only Tailwind setup: the import, the `dark`
  variant, the Inter `@font-face` and the `@theme` tokens. Never touch
  `assets/css/compiled/**`.
- Theme switches (dark, high contrast, forced colours, text size) and the
  focus outline are classes on `<html>` in `layouts/_default/baseof.html`;
  Markdown typography is variants on the content container in
  `layouts/partials/page.html`.
- Shortcode roots keep their `cag-*` class (`cag-intro`, `cag-features`) as an
  identifier; `cag-contrast-keep` exempts a subtree from the high-contrast
  repaint.
- Dark mode is expressed via the `dark:` variant with a custom variant
  declaration; do not introduce `prefers-color-scheme` media queries.

## 10. Deployment

`main` pushes and PRs are built once by the workflow under
`.github/workflows/`. The resulting artifact is deployed to Azure Static Web
Apps and packaged as an OCI image; default-branch pushes publish the image to
GHCR. Required order: `npm ci`, `npm run build:css`, `hugo`, `npm run check`,
`npm run check:drafts`, upload. Azure previews need the deployment token,
which GitHub withholds from fork and Dependabot PRs, so only same-repository
PRs get one; every PR still gets the build and the checks. Do
not change `app_location`, `api_location`, `output_location`, or the secret
name without aligning Azure side.

Unknown URLs: Azure rewrites them to `/404.html`
(`static/staticwebapp.config.json`), nginx in the image serves `/404.html`
or `/en/404.html` (`nginx/default.conf`). Both keep the 404 status, and the
page links to every language's homepage.

## 11. Do-not-touch list

- `assets/css/compiled/**`: generated.
- `public/**`, `resources/**`, `.hugo_build.lock`, `hugo_stats.json`.
- `node_modules/**`.
- `.github/workflows/**` unless that is the subject of the change.

## 12. Where the other Copilot files fit

- `.github/copilot-instructions.md`: thin always-loaded pointer to this
  document.
- `.github/instructions/*.instructions.md`: path-scoped rules (templates,
  content, CSS, workflows, shortcodes, data files, prose style)
  auto-applied by glob.
- `.github/skills/` holds the `new-section`, `new-shortcode` and
  `new-game-entry` scaffolds. Each has a `SKILL.md` file.
