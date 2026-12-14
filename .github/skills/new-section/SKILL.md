---
name: new-section
description: Scaffold a new bilingual content section under content/
disable-model-invocation: true
---
# New content section

Inputs:

- `${input:section}`: kebab-case folder name (becomes `content/${input:section}/`).
- `${input:titleHu}`: Hungarian section title.
- `${input:titleEn}`: English section title.
- `${input:summaryHu}`: Hungarian one-sentence summary (max 160 chars).
- `${input:summaryEn}`: English one-sentence summary (max 160 chars).

## Steps

1. Create the folder `content/${input:section}/`.
2. Check the translated link titles. The header includes every published
   top-level section after Home and sorts them by `LinkTitle` in each
   language. This defaults to the translated page title. Set matching
   weights on the two section indexes. The header uses weights to order
   the regular pages in each submenu, starting with the lowest weight.
3. Create `content/${input:section}/_index.md` (Hungarian default):

   ```markdown
   ---
   title: "${input:titleHu}"
   summary: "${input:summaryHu}"
   weight: <chosen weight>
   ---

   {{< intro >}}
   Rövid bevezető a szekcióhoz.
   {{< /intro >}}
   ```

4. Create `content/${input:section}/_index.en.md` with matching
   `weight` and translated copy:

   ```markdown
   ---
   title: "${input:titleEn}"
   summary: "${input:summaryEn}"
   weight: <same weight>
   ---

   {{< intro >}}
   Short intro for this section.
   {{< /intro >}}
   ```

5. If the section has custom behaviour flags, check whether an existing
   `params.cag.*` flag in `hugo.yaml` already covers it before adding a
   new one.
6. Run `npm run build` and report any template errors.

## Invariants to double-check

- Both `_index` files exist and share `weight`.
- Neither sets `url`, `slug`, or `aliases`.
- Hungarian comes first; English mirrors it.
- No changes to `hugo.yaml` unless a new behaviour flag is genuinely
  needed.
