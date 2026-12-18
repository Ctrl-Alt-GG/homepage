---
description: Bilingual content rules for Markdown under content/
applyTo: 'content/**/*.md'
# Claude Code reads paths; Copilot reads applyTo.
paths:
  - "content/**/*.md"
---

# Content rules (Hungarian + English)

## Pairing rule

Every page exists twice:

- `content/<path>/<slug>.md`: Hungarian (default language)
- `content/<path>/<slug>.en.md`: English

Section indexes follow the same rule (`_index.md` / `_index.en.md`).
Creating, renaming, or deleting one half without the other breaks parity
and must not be done.

## Frontmatter

Required keys on every content page:

- `title`: translated per locale.
- `summary` or `description`: translated per locale, one sentence,
  ≤160 characters.
- `weight`: integer, identical across the language pair, unique within
  the section (conventionally multiples of 10).

Optional:

- `date`: ISO date; identical across the pair.
- `draft: true` while WIP; remove before merging to `main`.
- `images`: a list whose first entry is the page's share image, either a
  resource of the page (`"2026-12.jpg"`) or of another bundle
  (`"recap/third-episode/2026-16.jpg"`). Without it the page shares the
  homepage's image. The resource needs a `params.alt` in each language.

`npm run check` fails on a published page without its own `summary` or
`description`, so search results and shares never fall back to generic text.

Do not set `url`, `slug`, or `aliases` unless intentionally diverging
from Hugo's defaults; they desync the two locales.

## Authoring with shortcodes

Compose pages out of the project shortcode library rather than raw HTML:

```markdown
{{< intro >}}Opening paragraph (renders inside .cag-intro).{{< /intro >}}

{{< features heading="Why come?" >}}
  {{< card icon="🎮" title="Real LAN" >}}No lag, just skill.{{< /card >}}
  {{< card icon="🏆" title="Tournament" >}}Compete with your team.{{< /card >}}
{{< /features >}}

{{< cag/image breakpoints=true class="mt-3 h-80 w-full object-cover rounded-lg shadow" fetchpriority="high" loading="eager" src="gamingroom.webp" alt="Berendezett gaming terem gépekkel és székekkel" >}}
```

Use the English description on the English homepage.

```markdown
{{< cag/image breakpoints=true class="mt-3 h-80 w-full object-cover rounded-lg shadow" fetchpriority="high" loading="eager" src="gamingroom.webp" alt="A fully set up LAN party gaming room with PCs and chairs" >}}
```

- Use `cag/image` for every image (handles WebP + responsive breakpoints).
- Use `cag/gallery` for galleries; do not hand-roll `<figure>` + `<img>`
  combos.
- Consult `layouts/_shortcodes/` for the current parameter contract; extend
  rather than fork when a shortcode almost fits.
- **No HTML in a content file**, not even a `<strong>` or an `<a>` inside a
  shortcode's body: write Markdown (`**bold**`, `[text](url)`), which every
  shortcode that takes text renders. `npm run check` fails on any tag or
  comment.
  If no existing shortcode fits a repeated pattern (a
  list of items, an embedded map, a pair of CTA buttons, ...), add a new
  one under `layouts/_shortcodes/cag/` (see
  `.github/instructions/shortcode-authoring.instructions.md`) instead of
  inlining HTML. This keeps content files translatable/diffable and
  keeps presentation changes to one template instead of every page that
  copy-pasted the markup.

## Writing style

- Hungarian copy is primary: write the Hungarian version first, translate
  after, and cross-check tone and structure match.
- Sentence case in headings; keep depth shallow (H2/H3 mostly).
- Cross-page links use `ref`/`relref`, never a hard-coded URL.

## Page resources

Images and downloads placed next to a Markdown file are page resources.
Reference them by filename (e.g. `src="gamingroom.webp"` inside
`cag/image`), not by absolute `/static/...` paths, so page bundles stay
portable.
