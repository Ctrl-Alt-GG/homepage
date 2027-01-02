---
description: Bilingual content rules for Markdown under content/
applyTo: 'content/**/*.md'
paths:
  - "content/**/*.md"
---

# Content and page bundles

Pair `_index.md` with `_index.en.md` for sections and `index.md` with `index.en.md` in an episode bundle. Use YAML front matter (`gray-matter` compatible). Give each sibling section a distinct integer `weight`. Navigation reads `linkTitle` and falls back to `title`. Use `relref` for internal links.

Every published page needs a one-sentence `summary` or `description` of at most 160 characters. Keep `weight`, `date`, `eventDate`, `draft`, and `slug` identical across language pairs. Keep Markdown free of raw HTML.

## Photographs and recaps

Use `cag/image` with a local page or asset resource, and group episode photos inside `cag/gallery`. Describe what each photo shows in the resource's `params.alt` in both languages.

Every recap episode under `content/recap/<episode>/` must set `date` (publication date), `eventDate` (date of the LAN), and `images` (a list naming its cover image resource, e.g. `["2026-12.jpg"]`). Use `teaser` when the listing card needs shorter wording than `summary`. Both `content/recap/_index*.md` files cascade `build.publishResources: false` so only resized, metadata-stripped WebP derivatives ship in `public/`.
