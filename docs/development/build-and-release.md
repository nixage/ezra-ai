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

The [CI workflow](../../.github/workflows/ci.yml) validates feature branch names on push and runs lint, typecheck,
formatting, and tests on pull requests into `develop` and pushes to `develop` or `main`. The publish job on
eligible `develop` pushes publishes `dist/ezra-ai-cli` as a `next` candidate after checks pass. It uses the
registry and access from the package manifest.

| Workflow and source | GitHub environment | Version example | npm tag |
| --- | --- | --- | --- |
| `ci.yml`, push to `develop` | `npm-next` | `0.0.5-next.52361584845` | `next` |

The publish job passes the computed version to `npm run ci:release:publish`, selects `--configuration=next`,
and bypasses the Nx cache. The [publish configuration](../../packages/cli/project.json) runs `cli:build` before
updating the built manifest and publishing the package under `next`.

Candidate versions use the current workspace version and the repository-wide workflow run ID. This avoids reusing
candidate versions when the workflow file changes. Restarting a run keeps its ID and candidate version. If a publish
job fails, check whether npm already accepted that exact version before retrying. An accepted version can no longer
be published under the same version number. A new eligible push creates a new candidate version. The npm tag
follows the last successful publish.
Install a candidate by its tag, or pin its exact version to repeat the same test later.

```sh
npm install -g @ezra-ai/cli@next
```

For a smoke test, install `@ezra-ai/cli` into a temporary npm prefix and run `ezra-ai setup` with isolated `HOME`
and `CODEX_HOME`. Check that setup installs the bundled skills, guides, and agents.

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

## Roll Out the CI and Release Workflows

Use this order when replacing the older branch and release workflows on GitHub:

1. **Configure the candidate publisher.** Add `ci.yml` / `npm-next` with **Allow npm publish** enabled
   before the first eligible push that uses `ci.yml` on `develop`. Keep the old `develop.yml` connection until
   the new workflow publishes a candidate successfully. npm requires a first successful publish within two
   days of adding a publisher. [Trusted publishing](https://docs.npmjs.com/trusted-publishers/#trusted-publisher-configuration-expiry)
2. **Verify the new Develop checks.** Confirm that a PR into `develop` reports **Verify changes** and that
   the resulting push publishes `next` and reports **Verify develop**. If the run was triggered by the release
   app, expect **Verify develop** with candidate publishing skipped.
3. **Switch the required check for `main`.** For the `develop → main` PR, verify that **Verify develop**
   passed on the current head commit. Replace **Verify changes** with **Verify develop** in the `main`
   ruleset and confirm that the PR's merge box recognizes it. GitHub can require the status on its test merge
   commit when that commit already has a status. Check the PR merge box to confirm which commit GitHub evaluates.
   [Required status checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks#conflicts-between-head-commit-and-test-merge-commit)
4. **Configure the stable publisher.** Before pushing the first stable tag that uses the new workflow, add
   `release.yml` / `npm-stable` with **Allow npm publish** enabled. Retire the old `stable.yml` connection
   after a successful publish from `release.yml`.

## Release a Stable Version

1. **Check publishing access.** Use protected `main` as the GitHub default branch. Restrict deployment to
   the `develop` branch for `npm-next` and `release-*` tags for `npm-stable`. For `@ezra-ai/cli`, configure
   [Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) with `ci.yml` / `npm-next` and `release.yml` /
   `npm-stable`. Enable `npm publish` for each publisher. Grant release-tag creation access to people trusted to
   publish Ezra releases. The [CLI manifest](../../packages/cli/package.json) declares the publishing repository.
   Confirm npm scope access before the first public release. For an existing installation, follow the
   [workflow rollout order](#roll-out-the-ci-and-release-workflows).
2. **Prepare a version from `main`.** In GitHub Actions, open [Release](../../.github/workflows/release.yml) and
   select **Run workflow**. Choose `main` and a version increment of `patch`, `minor`, or `major`. Before changing
   the version, the job requires the latest `ci.yml` push run on `main` for the selected commit to have succeeded. If the check fails,
   wait for CI to pass, then dispatch the workflow again. The preparation job updates the workspace and CLI
   versions and lockfile, runs `npm run ci:format` across the workspace, and checks the resulting commit before merging
   it into `develop`.
   It pushes the updates to `main` and `develop` together with the `prepared-release-<version>` tag in a single
   atomic push using the private `nixage-ezra-release` GitHub App. If the merge conflicts, resolve the conflict
   between `main` and `develop` before preparing the release again.
3. **Create and push the Git tag.** Create `release-<version>` at the commit recorded by the corresponding
   `prepared-release-<version>` tag. For example:

   ```sh
   git fetch origin --tags
   git tag release-0.0.6 prepared-release-0.0.6
   git push origin refs/tags/release-0.0.6
   ```

   Pushing `release-0.0.6` starts the **Publish stable package** job in [Release](../../.github/workflows/release.yml).
   It verifies that both tags point to the same commit in `main` and that the release tag matches the package version.
   It then builds the CLI and publishes it to npm under `latest`.
4. **Verify the release.** Check that `@ezra-ai/cli@latest` resolves to the expected version, then smoke-test
   the CLI from a clean prefix. To share release notes, create a GitHub Release from the existing tag.
5. **Recover a failed release.** If npm has yet to accept the version, re-run the tag-triggered Release run.

### Configure the release app and branch rules

Install the private `nixage-ezra-release` GitHub App only on this repository with **Contents: Read and write**.
In the `release-prepare` GitHub environment, allow deployments from `main` and store the app's client ID as
`EZRA_RELEASE_APP_CLIENT_ID` and its private key as `EZRA_RELEASE_APP_PRIVATE_KEY`. The
[shared preparation action](../../.github/actions/prepare-release/action.yml) uses the app to obtain a short-lived token
for its atomic push. App pushes to `develop` run checks and skip the candidate publish job.

Require **Verify changes** from GitHub Actions and squash merging for pull requests into `develop`. Give the
release app **Always allow** on the `develop` ruleset that requires a pull request for branch updates. The app
needs to update `develop` and `main` together during release preparation.

Use two active rulesets for `main`. Keep deletion and force-push protection in `Protect main` with an empty bypass
list. In `Require PR + CI`, require pull requests, zero approvals, resolved conversations, and **Verify develop**
from GitHub Actions. Allow merge commits. Give the release app **Always allow** on this ruleset so the release job
can push after its own checks pass. For an existing ruleset, follow the [required-check rollout](#roll-out-the-ci-and-release-workflows).
If `main` requires branches to be up to date, use an authorized update that preserves `main`'s ancestry to bring
those commits into `develop`. Release preparation does this when it merges the release commit into `develop`.
For a separate sync, use a merge commit or fast-forward through an authorized path. A squash merge copies the
changes and leaves the original commits out of `develop`'s history.

Use a tag ruleset to protect `prepared-release-*` and `release-*` from updates and deletion. To enforce who can
create tags, add separate creation rulesets. Allow the release app to create `prepared-release-*`, and allow
designated maintainers to create `release-*`. Scope each bypass to its creation ruleset so it grants no exception
to the update and deletion protections. [GitHub ruleset creation restrictions](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#restrict-creations)
