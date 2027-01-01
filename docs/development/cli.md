---
title: CLI Development
description: How to maintain the Ezra command, resolve its resources, and apply an installation safely.
---

# CLI Development

CLI source and unit tests live in `packages/cli/bin/`. Packaging and release workflow tests live in
`packages/cli/testing/`. Declare runtime dependencies in the CLI package manifest and honor its Node.js engines range.

## Entry Point

`ezra-ai setup` installs or updates resources. `ezra-ai reinstall` repairs an existing installation. Parse options before resolving the profile or inspecting target files. Codex is the default and the implemented provider. Keep help and version available outside a repository.

## Resolve Paths

Resolve packaged resources from the `resources/` directory inside the installed `@ezra-ai/cli`. Resolve the profile from the current OS user and `CODEX_HOME`. The current working directory is available to the planning skills for project selection and does not determine any setup destination.

## Write Files Safely

Keep command options, output and confirmation in the CLI and command handlers. Both commands use `bin/synchronization/plan.mjs` to build the complete [installation plan](../architecture/synchronization.md#planning-changes) without writing. Share resource mapping, path checks, ownership, manifest handling and instructions parsing. Only setup can initialize ownership. Only reinstall can schedule a restore.

Pass the original plan to `apply.mjs` after any required confirmation. A fresh plan can detect changes during confirmation but must never replace the one the user approved. Check ownership and file content again before replacing a managed file. Preserve bytes outside the managed instructions block, publish the manifest last and verify the final state before reporting reinstall success. Report completed actions if a write fails.

## Verify the Change

Run `npm run typecheck` and the [CLI tests](testing.md). Verify runtime dependencies and paths from the [packaged CLI](build-and-release.md#test-the-packaged-cli).
