---
description: Conventions for Hugo Go templates under layouts/
applyTo: 'layouts/**/*.html'
# Claude Code reads paths; Copilot reads applyTo.
paths:
  - "layouts/**/*.html"
---

# Hugo template conventions

## Entry points

- `layouts/baseof.html` wraps every page.
- `layouts/all.html` fills its `main` block for every kind of page, and
  `layouts/404.html` for the not-found page.
- Prefer adding a partial over adding a template for one kind of page.
- Partials live in `layouts/_partials/`, shortcodes in `layouts/_shortcodes/`
  and render hooks in `layouts/_markup/`.

## Idioms

- Open templates with `{{ $page := . }}` and work off `$page`.
- Read parameters with `.Param "cag.site.color"` so values cascade site to
  section to page.
- Respect site-wide `params.cag.*` flags: when a flag such as
  `cag.countdown.enabled` is false, the corresponding partial must no-op.
  Read them with `.Param` so a page can override the site value.
- Pipe user-provided text through `markdownify | plainify | htmlUnescape`
  before embedding into attributes (`<title>`, `<meta content="...">`,
  `alt`, `content` in OpenGraph meta).
- Icons are rendered via `{{ partial "icon.html" (dict "name" "..." "size" 18) }}`.
- A language's key, locale and display name are `.Language.Name`,
  `.Language.Locale` and `.Language.Label`. The old `Lang`, `LanguageCode`
  and `LanguageName` are deprecated, and Hugo does not warn about them.

## Partials vs shortcodes

- **Partials** compose templates (`{{ partial "head/css.html" . }}`).
- **Shortcodes** are the authoring API invoked from Markdown with
  `{{< name ... >}}`.
- Do not call shortcodes from templates; do not expect partials to be
  reachable from Markdown.

## Internationalisation

- All user-facing strings go through `{{ i18n "key" }}`; add every new
  key to **both** `i18n/hu.yaml` and `i18n/en.yaml` in the same commit.
- Use `ref`/`relref` for cross-page links so they resolve per locale.

## Remote resources

- Game covers resolve through `layouts/_partials/game-image.html` only. It
  fetches the `data/games.yaml` source with `resources.GetRemote` and fails
  the build when it cannot, and returns the entry's crop `anchor`. Use that
  partial instead of fetching covers yourself, and never emit the source
  URL into the page.
- When a template has to fetch something else remotely:
  1. Wrap the call in `try` and handle `.Err`, plus a nil value (a 404).
  2. Check `.MediaType` before processing an image.
  3. Fail the build (`errorf`) when the fetch fails, rather than emit a
     page that loads anything from a third party in the browser.

## Safety

- Prefer `markdownify` over `safeHTML` unless you own the HTML fragment.
- Keep templates idempotent: no global state, no writes outside render.
