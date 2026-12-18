---
name: verify
description: Check a change to the site the way a visitor would meet it. Runs every check, serves the site, goes through the changed pages in both languages, screenshots them when a browser can start, and breaks the change once on purpose. Use before a commit and before saying a change works.
---
# Verify a change

Do every step for any change to the site, and report what each one showed,
with its output. A step you could not run goes in the report as not run,
with the reason.

## 1. Run the checks

```bash
bash scripts/check.sh
```

It installs the dependencies when they are missing, builds the site as CI
does, runs every check and ends with a list of what failed. From a fresh
clone the first run takes about a minute and a half (`npm ci` and the game
covers); later runs take about 20 seconds.

It needs Node (version in `.nvmrc`) and Hugo extended at the version the
"Install Hugo" step of `.github/workflows/azure-static-web-apps-*.yml` pins.
Without Hugo, in a cloud session, install that release the way the workflow
does, into `~/.local/bin`. Don't swap in another Hugo version.

## 2. Serve the site

```bash
npm run build:css
hugo server --port 1313 --disableLiveReload   # add --buildDrafts for a draft page
```

Run the server in the background and stop it, by its task id, when you are
done. Hungarian pages are at `http://localhost:1313/<path>/`, English ones
at `http://localhost:1313/en/<path>/`. After a CSS change, run
`npm run build:css` again.

## 3. Go through what changed

For each page the change touches, in both languages:

- `curl -s -o /dev/null -w '%{http_code}\n' <url>` answers 200, and the
  page's HTML has the change: grep it for the new text or class.
- For a template, partial or shortcode, find every page that uses it
  (`grep -rl '<name>' content/ layouts/`) and check those pages too.
- Follow every link you added or changed. An unknown URL such as
  `/no-such-page/` must answer 404 with the site's 404 page.

## 4. Look at it

When a browser can start, screenshot each changed page on a desktop and a
phone, in light and dark, in both languages, and save the files outside the
repository:

```bash
npx -y playwright screenshot --full-page --viewport-size=1280,800 http://localhost:1313/en/program/ program-en-desktop.png
npx -y playwright screenshot --full-page --viewport-size=390,844 --color-scheme=dark http://localhost:1313/program/ program-hu-phone-dark.png
```

Open every screenshot and look at it. Report what you saw: text that
overflows or gets cut off, contrast in dark mode, a layout that breaks on
the phone, a card that no longer matches the other cards on the site. Taking
the picture is not the check.

If Chromium exits with a missing shared library such as `libnspr4.so`, the
system packages are missing. Say so in the report and ask the user to run
`sudo npx playwright install-deps chromium` once; still do the other steps.
In a cloud session, run `npx -y playwright install --with-deps chromium`
first.

## 5. Break it once on purpose

Undo one essential part of your change, such as one language's copy of a
page, an image's alt text or a link's target, and run `bash scripts/check.sh`.
It should fail and name the problem. Put the change back and run it again
until it passes. If nothing fails, no check covers the change: say so in the
report.

## 6. Report

Give the last lines of `scripts/check.sh`, the status codes, every
screenshot with what it shows, and what the deliberate break produced. Name
anything you could not check.
