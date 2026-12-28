---
title: CLI Development
description: How to maintain the Ezra command, resolve its resources, and apply an installation safely.
---

# CLI Development

CLI source and unit tests live in `packages/cli/bin/`. Packaging and release workflow tests live in
`packages/cli/testing/`. Declare runtime dependencies in the CLI package manifest and honor its Node.js engines range.

## Entry Point

`ezra-ai setup` is the public installation command. Parse options before resolving the profile or inspecting target files. Codex is the default and the implemented provider. Keep help and version available outside a repository.

## Resolve Paths

Resolve packaged resources from the `resources/` directory inside the installed `@ezra-ai/cli`. Resolve the profile from the current OS user and `CODEX_HOME`. The current working directory is available to the planning skills for project selection and does not determine any setup destination.

## Write Files Safely

Build the complete [installation plan](../architecture/synchronization.md#planning-changes) before applying it. Check ownership and file content again before replacing a managed file. Preserve bytes outside the managed instructions block, record the manifest last, and report remaining work after interruptions.

## Verify the Change

Run `npm run typecheck` and the [CLI tests](testing.md). Verify runtime dependencies and paths from the [packaged CLI](build-and-release.md#test-the-packaged-cli).
