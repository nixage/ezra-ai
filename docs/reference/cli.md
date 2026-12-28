---
title: Ezra CLI Reference
description: How to preview and apply Ezra setup and locate the installed Codex resources.
---

# Ezra CLI Reference

Ezra requires Node.js 22.12.0 or later. Install `@ezra-ai/cli` globally and run `ezra-ai setup` from any directory.

```sh
npm install --global @ezra-ai/cli
```

To run setup without a global installation, use `npx @ezra-ai/cli setup`.

## Help and Version

`ezra-ai --help` lists commands. Use `ezra-ai setup --help` for setup options and `ezra-ai --version` for the installed version.

## Setup

```sh
ezra-ai setup --agents codex --dry-run
ezra-ai setup --agents codex
```

| Option | Purpose |
| --- | --- |
| `--agents <provider>` | Select one provider. The supported and default value is `codex`. |
| `--dry-run` | Preview planned writes and removals without writing files. If setup encounters a conflict, it reports it and exits with status `1`. |
| `--force` | Add existing resources to the manifest when their paths and contents exactly match the expected Ezra files. Combine with `--dry-run` to preview them as `adopt` actions. |

Setup registers the first Codex profile used under an OS user account before writing its resources. It updates its managed files and block in the profile's `AGENTS.md`. The global skill directory is shared by profiles, so setup fails before writing when another profile owns Ezra.

| Path with the default profile | Purpose |
| --- | --- |
| `~/.agents/.ezra-owner.json` | The Codex profile that owns the installation. |
| `~/.agents/skills/ezra-*/` | Global skills and their assets. |
| `~/.codex/agents/ezra-*.toml` | Ezra agent definitions. |
| `~/.codex/ezra/docs/` | Shared documentation and index. |
| `~/.codex/ezra/manifest.json` | Managed resource state. |
| `~/.codex/AGENTS.md` | Global instructions with the managed Ezra block. |

Paths under `~/.codex` follow the selected [Codex profile](configuration.md). An update refreshes resources and preserves the text outside the Ezra block. Run setup again after installing a new package version.

## Exit Codes

Setup returns `0` for a successful install or preview, including an up-to-date installation. It returns `1` for invalid arguments, a conflict, or a file operation error. See [Setup and Recovery](../architecture/synchronization.md) for conflict and retry behavior.
