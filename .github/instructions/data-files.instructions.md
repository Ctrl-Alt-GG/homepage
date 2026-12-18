---
description: Rules for structured data files under data/
applyTo: 'data/**/*.{yaml,yml,toml,json}'
# Claude Code reads paths; Copilot reads applyTo.
paths:
  - "data/**/*.{yaml,yml,toml,json}"
---

# Data files

Hugo exposes everything under `data/` as `site.Data.<filename>`. Templates
read from it, so the shape of these files is part of the template
contract.

## `data/games.yaml`

- Each slug maps to `image` (the artwork's source URL), `alt` (`hu` and
  `en`, both required; the build fails without them) and, optionally,
  `anchor` (where the 460x215 card crop comes from, e.g. `Top`, when the
  default Smart crop cuts off a logo).
- A game on the Games page also carries its card: `name`, `group`,
  `order`, `url`, `tournament`, `lan_server` and `description`, explained in
  the file's header and checked by `layouts/_partials/func/games.html`.
  `{{< game-cards group="free" >}}` renders one group of them.
- `schedule-entry` takes the slug for its artwork (`game="factorio"`).
  Renaming a slug orphans every reference, so treat it as a breaking change
  and grep `content/` first.
- Covers are fetched at build time and never committed: the repository
  holds no binaries the build can download. A cover that cannot be fetched
  (an error, a 404, or a response that is not an image) fails the build.
- Prefer permanent URLs on the publisher's own CDN: Steam app headers at
  `https://cdn.cloudflare.steamstatic.com/steam/apps/<id>/header.jpg`, or
  the Microsoft Store catalog for games that are not on Steam. Check a new
  URL with a non-browser client (`curl -A "Go-http-client/2.0"`) before
  committing it; some sites reset anything that is not a browser.
- Keep entries grouped by provenance with the existing comment headers
  (Steam store art, official stores and sites, copies on third-party
  sites), with a comment on each non-Steam entry saying where the image
  comes from, so reviewers can audit it.
- No trailing whitespace; one entry per line; align values loosely for
  readability but do not reformat on unrelated edits.

## Adding a new data file

When introducing a new `data/*.{yaml,toml,json}` file:

1. Document its shape in a leading comment (YAML/TOML) or a paired
   README fragment.
2. Use stable keys (slugs, ids) rather than numeric indices; templates
   should iterate with `range` over values keyed by identity.
3. Keep bilingual labels together (e.g. `title_hu` and `title_en`
   beside each other) rather than splitting into sibling files.
4. Do **not** put secrets or tokens in `data/`. Everything here ships
   to the public build.

## General YAML hygiene

- Use double-quoted strings for URLs and anything containing `:` or
  `#`.
- UTF-8, LF line endings, no BOM.
- Keep ordering stable across edits (alphabetical or grouped) so
  diffs stay reviewable.
