---
title: Build and Release
description: How to build and test the bundled CLI package, verify release candidates, and publish stable versions to npm.
---

# Build and Release

`@ezra-ai/cli` ships the `ezra-ai` command with its shared resources. Test the archive locally and verify published
releases with a clean install from npm.

## Build the Packages

Use the Node.js version in [`.nvmrc`](../../.nvmrc). Run `npm ci` in a fresh checkout, then run the
[workspace scripts](../../package.json) from the repository root.

```sh
npm run lint
npm run typecheck
npm run format:check
npm test
npm run build:packages:all
(cd dist/ezra-ai-cli && npm pack --dry-run)
```

The workspace build clears `dist/`. [`cli:build`](../../packages/cli/project.json) assembles the CLI, its manifest,
and the resources from [`packages/cli/resources/`](../../packages/cli/resources/) in `dist/ezra-ai-cli/`.
The full build bypasses the Nx cache.

Inspect the file list from `npm pack --dry-run`. The archive contains `bin/index.mjs`, its imports, the module
resources under `resources/`, the repository README, and the MIT license. Keep tests and local repository
instructions out of the archive.
Keep symbolic links out of `bin/` and `resources/` because the copy step can follow them.

## Test the Packaged CLI

Run the packaged CLI test from the repository root.

```sh
npm test -- --runInBand --runTestsByPath packages/cli/testing/build.spec.ts
```

The test serves the CLI archive from an isolated local registry and installs it into a temporary npm prefix. It starts
setup outside the workspace and checks the bundled resources in a temporary Codex profile.

## Publish for the First Time

After the checks on `main` pass, build and inspect the CLI archive. Use the workspace Node.js version, npm CLI
`11.15.0` or later, and an npm account with publishing rights in the `@ezra-ai` scope and two-factor
authentication. [npm staged publishing prerequisites](https://docs.npmjs.com/staged-publishing/#prerequisites)

```sh
npm run build:packages:all
cd dist/ezra-ai-cli
npm pack --dry-run
npm stage publish --access public
```

Review the staged archive and approve it in npm's **Staged Packages** or with `npm stage approve <stage-id>`.
Use two-factor authentication for approval. npm may show `0.0.0-stage` until approval for a new package. Configure
the Trusted Publishers in the package settings before the first automated publish.

## Release a Stable Version

1. **Configure publishing access.** In npm, configure [Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)
   for `nixage/ezra-ai`, workflow `release.yml`, and environment `npm-stable` with **Allow npm publish** enabled.
   Restrict that GitHub environment to `release-*` tags.
2. **Update the version.** On a feature branch from `main`, set the next version in the root and CLI manifests
   and regenerate the lockfile. For example, to prepare version `0.0.2`, run these commands from the repository root:

   ```sh
   npm ci
   npm version 0.0.2 --workspaces --include-workspace-root --no-git-tag-version --ignore-scripts --package-lock-only --no-audit --no-fund
   npm run ci:format
   ```

   Commit the version files and merge the feature branch into `main` through a pull request.
3. **Tag the tested commit on `main`.** Fetch `main`, confirm the selected commit contains the intended version,
   and wait for its successful CI push run. For example:

   ```sh
   git fetch origin main
   release_commit="$(git rev-parse FETCH_HEAD)"
   git show "$release_commit:packages/cli/package.json"
   ```

   After verifying that exact SHA in GitHub Actions, create and push the matching release tag:

   ```sh
   git tag release-0.0.2 "$release_commit"
   git push origin refs/tags/release-0.0.2
   ```

   [Release](../../.github/workflows/release.yml) checks the tag against the CLI version, the commit's ancestry in
   `main`, and the latest CI push result for that exact commit on `main`. It builds the package and publishes it
   to npm under `latest` when all checks pass.
4. **Verify the release.** Check that `@ezra-ai/cli@latest` resolves to the intended version, then smoke-test
   the CLI from a clean prefix and isolated Codex profile. To share release notes, create a GitHub Release from the
   existing Git tag.
5. **Recover a failed release.** Check whether npm accepted the version. If the version is still unpublished,
   resolve the error and rerun the tag-triggered Release run. An already published version requires a new version
   for further changes.

### Configure branch and tag rules

Use `main` as the base for feature branches. Merge pull requests into `main` with squash after the required
**Checks** job passes. Keep deletion and force-push protection on `main`.

Restrict creation, updates, and deletion for all Git tags. Give the repository owner the only bypass for this
tag ruleset. [GitHub rules for tags](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#restrict-creations)

### Retire previous release settings

After the tag-only workflow is active, remove the unused `ci.yml` / `npm-next` Trusted Publisher and the old
`next` dist-tag if it still exists. Existing published versions remain available by version number. Keep
`release.yml` / `npm-stable`. If the old release app and `release-prepare` environment were only used for
automated version bumps, retire the environment and remove the app's branch ruleset bypasses.
