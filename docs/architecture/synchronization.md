---
title: Setup and Recovery
description: How Ezra plans global changes, protects personal files, and reports interrupted installs.
---

# Setup and Recovery

## Planning Changes

Setup builds expected files from the installed resources and compares them with the files on disk. `ezra-ai setup --dry-run` shows the same plan as setup without writes. Setup checks ownership, collisions, resource links, and the managed instructions block before applying changes.

## Manifest

The manifest in `<Codex home>/ezra/manifest.json` records the release and hashes of the managed files or block. It is written after the resource changes. During an update, matching hashes identify files Ezra can replace. Other files and edits are surfaced as conflicts.

## File System Boundaries

Setup targets global skills under the OS user's home and the configured Codex home. The ownership record ties the shared skill paths to the first profile. Setup updates only the Ezra block in the profile's `AGENTS.md`. Plans under `ezra/plans/` remain user-managed.

## Resolving Conflicts

Use `ezra-ai setup --dry-run` to identify paths that need attention. For a duplicate skill or role, review the other definition, then move or rename it if it should be kept. For edits inside the managed instructions block, save the custom text outside the block before removing the conflicting block. Keep the original personal text. An active `AGENTS.override.md` takes precedence over the global `AGENTS.md`; decide which instructions should be active before repeating setup.

## Interrupted Writes

1. Fix the reported write error. The CLI lists completed actions if it was able to catch the error.
2. Run `ezra-ai setup --dry-run`. During an update, setup recognizes previously managed files that already match the expected bytes. If setup also wrote new resources before saving the manifest, use `ezra-ai setup --force --dry-run` to preview adding exact matches to the manifest. Conflicting contents still require manual review. If an interrupted first install left an Ezra block in `AGENTS.md` without a manifest, remove only the confirmed Ezra block and retain the rest of the file.
3. Review the preview and rerun setup with the same options, omitting `--dry-run`. A second successful setup reports no changes.
