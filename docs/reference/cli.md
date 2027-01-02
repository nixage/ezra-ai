---
title: Ezra CLI Reference
description: How to install, update and restore Ezra resources in the active Codex profile.
---

# Ezra CLI Reference

Ezra requires Node.js 22.12.0 or later. Install `@ezra-ai/cli` globally and run `ezra-ai setup` from any directory.

```sh
npm install --global @ezra-ai/cli
```

To run setup without a global installation, use `npx @ezra-ai/cli setup`.

## Help and Version

`ezra-ai --help` lists commands. Use `ezra-ai setup --help` or `ezra-ai reinstall --help` for command options and `ezra-ai --version` for the installed version.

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

## Reinstall

```sh
ezra-ai reinstall --dry-run
ezra-ai reinstall
```

Use reinstall to repair an existing installation. It reads the resources bundled with the running CLI and shows its version and the selected profile. It leaves the npm installation and the current project alone. The profile must own the installation and have a valid manifest. For a first installation, use `setup`.

Setup protects local edits even with `--force`. Reinstall can discard them. Review the paths before typing `y` or `yes`. Pressing Enter, declining, interrupting the prompt or ending input cancels the operation. An up-to-date profile needs no confirmation.

| Option | Purpose |
| --- | --- |
| `--dry-run` | Preview without prompting or writing, even with `--yes`. |
| `--yes` | Skip confirmation. Required to apply changes without an interactive terminal. All checks still run. |

The preview lists `create` for missing files, `update` for ordinary replacements and `delete` for unchanged files retired by this release. A `restore` **discards local edits** to a tracked file or the Ezra instructions block. Save those edits separately before confirming. An `adopt` adds an exact copy at the expected path to the manifest without rewriting it. Future updates can replace or remove the adopted file.

The first conflict stops planning before any action list, prompt or write. Resolve that conflict and preview again. See [Setup and Recovery](../architecture/synchronization.md) for interrupted writes and concurrent edits.

## Exit Codes

Both commands return `0` on success, including a preview or an up-to-date installation. Cancelling the reinstall prompt also returns `0`. Invalid arguments, conflicts, failed verification and file errors return `1`, as does a noninteractive reinstall that needs confirmation.
