---
name: new-game-entry
description: Add a game card entry to data/games.yaml
disable-model-invocation: true
---
# New game entry

Inputs:

- `${input:slug}`: kebab-case slug (becomes the key in `data/games.yaml`
  and the image filename stem referenced from content).
- `${input:source}`: `steam` | `official-store` | `third-party`.
- `${input:url}`: absolute URL of the cover art (Steam CDN `header.jpg` is
  the canonical source, 460x215). The build fetches it every time.

## Validation before writing

1. Read `data/games.yaml`. If the slug already exists, stop and report.
   Do not overwrite silently.
2. Confirm the URL returns HTTP 200 and an image to a non-browser client,
   as Hugo is one: `curl -sI -A "Go-http-client/2.0" "${input:url}"`. Some
   sites (minecraft.net) reset such clients, and the build then fails.
3. Prefer the publisher's own art: Steam CDN app headers at
   `https://cdn.cloudflare.steamstatic.com/steam/apps/<id>/header.jpg`, or
   the Microsoft Store catalog for games that are not on Steam. A copy on a
   news site, blog or video thumbnail is a last resort: it can vanish at any
   time, and then the build fails until the entry is fixed.

## Steps

1. Look at the image and write what it actually shows, once in Hungarian and
   once in English. This is its alt text; the build fails without it.

2. Add the entry to the matching comment-delimited group in
   `data/games.yaml`, with a one-line provenance comment unless it comes
   from the Steam CDN:

   ```yaml
   # <Game>: <where the image is officially served>
   ${input:slug}:
     image: "${input:url}"
     alt:
       hu: "..."
       en: "..."
   ```

3. Do not commit the image: the build downloads it. If the card crop
   (460x215, Smart by default) cuts off a logo, add `anchor: "Top"` (or
   `Bottom`, `Left`, ...) to the entry.

4. Reference it from the Games page as a Markdown image in the card list,
   in both `content/program/_index.md` and `_index.en.md`:

   ```markdown
   - ![Game name](${input:slug}.jpg) [Game name](https://store.example/...)
   ```

   Append `*` to the link text if we host a server for it. Schedule rows can
   use it too: `{{< schedule-entry ... game="${input:slug}" >}}`.

5. Run `npm run build` and `npm run check`. A `game-image: cannot fetch`
   error names the slug whose URL needs fixing.

## Invariants to double-check

- Slug is unique within `data/games.yaml`.
- `alt.hu` and `alt.en` describe the artwork, not just the game's name.
- The entry lives in the group that matches where the image comes from.
- No trailing whitespace; one entry per line.
