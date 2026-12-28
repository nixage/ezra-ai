---
title: CLI Testing
description: How to test Ezra in isolated Codex profiles and verify its packaged installation.
---

# CLI Testing

Run tests with `npm test`. Keep test fixtures small and use a temporary OS user home and Codex home for tests that invoke setup. Launch the CLI with a separate working directory to verify that installation never writes to the caller's project.

## Run Checks

The [Nx preset](../../nx.preset.json) defines `lint` and `test` for the CLI and its resources. Run both with
`npx nx run-many --targets=lint,test --projects=ai-cli`. Use `npm run lint` and `npm test` for the full workspace.

## Choose the Test Level

Exercise public command behavior with the real CLI. Compare the planned `--dry-run` actions with actual effects, snapshot the profile and caller directory for conflicts, and check bytes around the managed instructions block. Validate resource names and links against the package source and the final installation layout.

## Verify Recovery

Use realistic starting states: an installed manifest with one matching update already on disk, or a first installation interrupted before the manifest was created. Check the paths reported by setup and that repeated operations preserve unmanaged files.

## Check Installed Artifacts

The [packaging test](../../packages/cli/testing/build.spec.ts) installs the single CLI archive from an isolated local registry and checks that setup uses its bundled resources. The test uses installed workspace dependencies only to serve third-party packages to that registry.

## Run CI Checks Locally

Run the same checks as GitHub Actions from the repository root.

```sh
npm run ci:lint
npm run ci:typecheck
npm run ci:format:check
npm run ci:test:unit:all
```

The CI test command includes checks for Markdown and packaged resources and generates JUnit and Cobertura reports under
`test-artifacts/jest/`. The regular `npm test` run skips coverage by default.

After checks on `main` pass, the Main workflow uploads the Cobertura report to [Codecov](https://app.codecov.io/github/nixage/ezra-ai/branch/main)
using GitHub OIDC. The README badge shows coverage for `main`, and `test-reports` keeps the original XML for each CI run.
