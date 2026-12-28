---
title: CLI Testing
description: How to test Ezra in isolated Codex profiles and verify its packaged installation.
---

# CLI Testing

Run tests with `npm test`. Keep test fixtures small and use a temporary OS user home and Codex home for tests that invoke setup. Launch the CLI with a separate working directory to verify that installation never writes to the caller's project.

## Run Checks

The [Nx preset](../../nx.preset.json) defines `lint` and `test` for the CLI and its resources. Run both with
`npx nx run-many --targets=lint,test --projects=cli`. Use `npm run lint` and `npm test` for the full workspace.
After changing a workflow or composite action, run `npm test` or run the Nx test target with `--skip-nx-cache` so it
reads the updated action files.

## Choose the Test Level

Exercise public command behavior with the real CLI. Compare the planned `--dry-run` actions with actual effects, snapshot the profile and caller directory for conflicts, and check bytes around the managed instructions block. Validate resource names and links against the package source and the final installation layout.

## Verify Recovery

Use realistic starting states: an installed manifest with one matching update already on disk, or a first installation interrupted before the manifest was created. Check the paths reported by setup and that repeated operations preserve unmanaged files.

## Check Installed Artifacts

The [packaging test](../../packages/cli/testing/build.spec.ts) installs the single CLI archive from an isolated local registry and checks that setup uses its bundled resources. The test uses installed workspace dependencies only to serve third-party packages to that registry.

## Workflow Scope

The [CI workflow](../../.github/workflows/ci.yml) runs jobs according to the event and branch.

| Event | Jobs |
| --- | --- |
| Push to a branch matching the feature push filter | Validate the feature branch name. |
| Pull request into `develop` | Run full CI and report **Verify changes**. |
| Push to `develop` | Run full CI, publish the `next` candidate on eligible pushes, and report **Verify develop**. |
| Push to `main` | Run full CI and upload coverage to Codecov. |

For `develop → main`, reuse the check from the push to `develop`. The
[Release workflow](../../.github/workflows/release.yml) handles manual preparation and tag-triggered stable publishing.

## Run CI Checks Locally

GitHub Actions workflows and local actions call workspace npm scripts through the `ci:*` entries in
[`package.json`](../../package.json). Use a dedicated `ci:*` entry when adding a CI/CD command. Define its command
directly when CI needs behavior that stays independent of the developer-facing script.

Run the same checks as GitHub Actions from the repository root.

```sh
npm run ci:lint
npm run ci:typecheck
npm run ci:format:check
npm run ci:test:unit:all
```

The CI test command includes checks for Markdown and packaged resources and generates JUnit and Cobertura reports under
`test-artifacts/jest/`. The regular `npm test` run skips coverage by default.

Full CI runs Codestyle, Test, and Coverage in order. Codestyle and Test use the
[shared CI setup action](../../.github/actions/setup-ci/action.yml) to run `npm ci` with the workspace Node.js version
and the npm download cache. The [shared Codestyle action](../../.github/actions/codestyle/action.yml) runs lint,
typecheck, and format check. The [shared Test action](../../.github/actions/test/action.yml) runs the suite and uploads
`test-reports`. The [shared Coverage action](../../.github/actions/coverage/action.yml) extracts the Cobertura XML
into `coverage-report`. **Verify develop** uses the
[shared verification action](../../.github/actions/verify-changes/action.yml) to check CI and candidate publishing.
It accepts a skipped publish from the release app. The `main` ruleset uses **Verify develop** on the head
commit of a `develop → main` pull request after the
[required check is switched in GitHub](build-and-release.md#roll-out-the-ci-and-release-workflows).
On `main`, the Codecov job downloads `coverage-report` and sends it to
[Codecov](https://app.codecov.io/github/nixage/ezra-ai/branch/main) using GitHub OIDC. The README badge
shows coverage for `main`.
