---
description: Rules for editing GitHub Actions workflows
applyTo: '.github/workflows/*.yml'
# Claude Code reads paths; Copilot reads applyTo.
paths:
  - ".github/workflows/*.yml"
---

# Workflow conventions

Deployment to Azure Static Web Apps happens through the workflow file in
this directory. Treat it as load-bearing.

## Build order (must not change)

1. `npm ci`
2. `hugo --environment production --minify`: builds the stylesheet with the
   Tailwind CLI from `node_modules`, fetches every game cover in
   `data/games.yaml` and fails if one cannot be fetched.
3. `npm run check`: links, images, the 404 target, language parity, drafts
   and page descriptions in `public/`, also written to the job summary.
4. `npm run check:drafts`: builds the drafts in memory and fails on a
   missing translation, since draft pages are not in the artifact.

The `build` job runs these steps once and uploads `public/` as the `site`
artifact. Deployment jobs must consume that artifact instead of rebuilding
the site. `scripts/check.sh` runs the same steps locally; keep the two consistent.

## Azure Static Web Apps deploy

- `app_location` must point at Hugo's output directory (`/public`). Do
  not change it unless Hugo's `publishDir` is also changed.
- `api_location` and `output_location` are empty on purpose: this is a
  pure static upload, no functions app.
- Keep `skip_app_build: true`; the shared `site` artifact is already built.
- The API token secret name encodes the Azure-generated site slug. Do
  not rename it without rotating the secret on the Azure side.
- `deploy_azure` and `close_pull_request_job` run for pushes and for pull
  requests from this repository only. GitHub withholds secrets from fork
  and Dependabot pull requests, so their preview would fail; they still get
  the `build` job and its checks.
- The `close_pull_request_job` tears down preview environments; keep it,
  with the same condition as `deploy_azure`.

## OCI image publish

- Package the shared `site` artifact; never rebuild Hugo in the Dockerfile.
- The image serves the site with `nginx/default.conf`, which keeps the base
  image's server and adds the 404 pages. `.dockerignore` must let both
  `public/` and `nginx/` through.
- Pull requests build the image without publishing it. Pushes to the default
  branch publish `latest` and commit-addressable tags to GHCR.
- Keep the runtime unprivileged and expose its non-root port.

## Versions

- The Hugo version is pinned in the workflow's "Install Hugo" step
  (`HUGO_VERSION`, the linux-amd64 archive from the Hugo releases page).
  Keep `.devcontainer/devcontainer.json` on the same version.
- Node version is read from `.nvmrc` via `actions/setup-node`'s
  `node-version-file`. Do not hard-code a Node version inline.

## Secrets and identity

- Azure authenticates with the Static Web Apps deployment token in
  `AZURE_STATIC_WEB_APPS_API_TOKEN_WHITE_BEACH_0B2E04503`. Rotate it in the
  Azure portal and update the secret; never print it or pass it to a job
  that runs for forks.
- GHCR uses the workflow's `GITHUB_TOKEN`. `id-token: write` exists only
  for the build provenance attestation (`actions/attest-build-provenance`)
  on pushes; do not widen it to other jobs.
- Never echo secrets to logs, never commit a secret value, never
  reference a secret in a PR-from-fork context without scoping.

## Before merging a workflow change

- Validate YAML locally; a broken workflow blocks deploys.
- Confirm the change is the subject of the PR; drive-by edits to the
  deploy workflow are discouraged.
