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

## Verify a Release Candidate

The [Feature workflow](../../.github/workflows/feature.yml) runs on feature pushes and pull requests. For a push,
the branch must match `feature/ez-<number>-<slug>`, with lowercase letters or digits in segments separated by single
hyphens. The workflow rejects other branch names that match its push trigger before installing dependencies. The
[Develop workflow](../../.github/workflows/develop.yml) runs on pushes to `develop`. Both workflows run lint,
typecheck, formatting, and tests. Pull requests run checks only. Feature candidate publishing is off by default.
To enable it, set the GitHub Actions repository variable `PUBLISH_FEATURE_RC` to `true`. When enabled, a feature push
publishes `dist/ezra-ai-cli` after checks pass. Develop publishes its `next` candidate after checks pass on eligible
pushes. Both publish jobs use the registry and access from the package manifest.

| Workflow and source | GitHub environment | Version example | npm tag |
| --- | --- | --- | --- |
| `feature.yml`, push to `feature/ez-10-docs` | `npm-feature` | `0.0.5-rc.31` | `feature-ez-10` |
| `develop.yml`, push to `develop` | `npm-next` | `0.0.5-next.32` | `next` |

Both workflows pass the computed version to `npm run ci:release:publish` and bypass the Nx cache. The Feature
workflow selects `--configuration=rc` and supplies the task tag. The Develop workflow selects `--configuration=next`,
which uses the `next` tag. Both [publish configurations](../../packages/cli/project.json) run `cli:build` before
updating the built manifest and publishing the package.

Candidate versions use the current workspace version and the number of the corresponding workflow run. Restarting an
existing run keeps the version number. A new push creates a new candidate version. The npm tag follows the last
successful publish.
Install a candidate by its tag, or pin its exact version to repeat the same test later.

```sh
npm install -g @ezra-ai/cli@feature-ez-10
npm install -g @ezra-ai/cli@next
```

For a smoke test, install `@ezra-ai/cli` into a temporary npm prefix and run `ezra-ai setup` with isolated `HOME`
and `CODEX_HOME`. Check that setup installs the bundled skills, guides, and agents.

## Publish for the First Time

After the checks on `main` pass, build and inspect the CLI archive. Use an npm account with publishing rights in
the `@ezra-ai` scope and two-factor authentication to [stage and approve the first public version](https://docs.npmjs.com/staged-publishing/).

```sh
npm run build:packages:all
cd dist/ezra-ai-cli
npm pack --dry-run
npm stage publish --access public
```

Set up the Trusted Publishers in the package settings after the package has been created. Configure
`develop.yml` / `npm-next` before the first push to `develop`. Run each new Trusted Publisher within two days
of configuring it so npm can validate it.

## Release a Stable Version

1. **Check publishing access.** Use protected `main` as the GitHub default branch. Restrict deployment to
   `feature/ez-*` branches for `npm-feature`, the `develop` branch for `npm-next`, and `release-*` tags for
   `npm-stable`. For `@ezra-ai/cli`, configure [Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) with
   `feature.yml` / `npm-feature`, `develop.yml` / `npm-next`, and `stable.yml` / `npm-stable`. Enable `npm publish`
   for each publisher. Grant feature-branch push and release-tag creation access to people trusted to publish Ezra
   releases. The [CLI manifest](../../packages/cli/package.json) declares the publishing repository. Confirm npm
   scope access before the first public release.
2. **Prepare a version from `main`.** In GitHub Actions, open [Prepare patch](../../.github/workflows/prepare-patch.yml),
   [Prepare minor](../../.github/workflows/prepare-minor.yml), or [Prepare major](../../.github/workflows/prepare-major.yml).
   Open the **Run workflow** menu, select `main`, and click **Run workflow**. The workflow updates the workspace and
   CLI versions and lockfile, commits the bump, and runs checks on that commit before merging it into `develop`.
   It pushes the updates to `main` and `develop` together with the `prepared-release-<version>` tag in a single
   atomic push using the private `nixage-ezra-release` GitHub App. If the merge conflicts, resolve the conflict
   between `main` and `develop` before preparing the release again. Restrict creation of these tags to the identity
   that pushes the prepared release commit and protect them from updates and deletion.
3. **Create and push the Git tag.** Create `release-<version>` at the commit recorded by the corresponding
   `prepared-release-<version>` tag. For example, fetch the tags and run `git tag release-0.0.6 prepared-release-0.0.6`.
   Pushing `release-0.0.6` starts the [Stable workflow](../../.github/workflows/stable.yml). It verifies that both tags
   point to the same commit in `main` and that the release tag matches the package version. It then builds the CLI and
   publishes it to npm under `latest`.
4. **Verify the release.** Check that `@ezra-ai/cli@latest` resolves to the expected version, then smoke-test
   the CLI from a clean prefix. To share release notes, create a GitHub Release from the existing tag.
5. **Recover a failed release.** If npm has yet to accept the version, re-run the Stable workflow for the same tag.

### Configure the release app and branch rules

Install the private `nixage-ezra-release` GitHub App only on this repository with **Contents: Read and write**.
In the `release-prepare` GitHub environment, allow deployments from `main` and store the app's client ID as
`EZRA_RELEASE_APP_CLIENT_ID` and its private key as `EZRA_RELEASE_APP_PRIVATE_KEY`. The
[shared preparation workflow](../../.github/workflows/prepare-release.yml) uses the app to obtain a short-lived token
for its atomic push. App pushes to `develop` run checks and skip the candidate publish job.

Use two active rulesets for `main`. Keep deletion and force-push protection in `Protect main` with an empty bypass
list. In `Require PR + CI`, require pull requests, zero approvals, resolved conversations, and the `Verify changes`
check from GitHub Actions. Allow squash merging. Add only the release app to this ruleset with **Always allow** so
the release job can push after its own checks pass.
