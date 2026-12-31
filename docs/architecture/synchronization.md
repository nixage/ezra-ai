---
title: Setup and Recovery
description: How Ezra plans global changes, protects personal files, and reports interrupted installs.
---

# Setup and Recovery

## Planning Changes

Setup builds expected files from the bundled resources and compares them with the files on disk. It checks ownership, collisions, resource links, and the managed instructions block before applying changes. `ezra-ai setup --dry-run` performs the same checks without writing files. It reports the first conflict it encounters and prints the action list only after planning succeeds.

## Manifest

The manifest in `<Codex home>/ezra/manifest.json` records the release and SHA-256 hashes of managed files and the Ezra instructions block. Setup writes it after updating resources and instructions. It can replace or remove an existing tracked file when its bytes match the recorded hash. A tracked file that already matches the expected bytes needs no rewrite, even if the recorded hash is older. A missing resource is recreated if the package still provides it. Other contents at a managed destination cause a conflict unless `--force` can adopt an untracked resource that already matches its expected path and bytes.

When updating from the former `ezra/docs/global/` layout, setup creates guides and the index under `ezra/docs/` and updates the managed instructions link. It deletes old files whose paths and hashes match the manifest. A modified tracked file blocks setup, and personal files at other paths stay in place.

## File System Boundaries

Setup targets global skills under the OS user's home and the configured Codex home. On the first install, setup writes the ownership record before any resources, so an interruption can reserve the profile before the manifest exists. Retry in the same profile. Setup updates only the Ezra block in the profile's `AGENTS.md`.

Discussions under `ezra/brainstorms/` and plans under `ezra/plans/` are user-managed. When a validator
moves between skills, setup replaces its unchanged managed copy through the manifest. It leaves old
discussions under `ezra/plans/<project-key>/brainstorms/` untouched. Skills ignore those files.

## Resolving Conflicts

Use `ezra-ai setup --dry-run` to identify the next path that needs attention. For a duplicate skill or role, review the other definition, then move or rename it if it should be kept. For edits inside the managed instructions block, save the custom text outside the block before removing the conflicting block. Keep the original personal text. An active `AGENTS.override.md` takes precedence over the global `AGENTS.md` and blocks setup. Decide which instructions should be active before repeating setup.

## Interrupted Writes

1. Fix the reported write error. The CLI lists completed writes when it catches a write error.
2. Run `ezra-ai setup --dry-run` in the same profile with the same package version. After an interrupted update, the previous manifest lets setup recognize tracked files and the managed block when they already match the new release. After an interrupted first install, the owner record can exist without a manifest, so files published before the failure are untracked. In either case, `ezra-ai setup --force --dry-run` previews adoption of untracked resources that exactly match their intended paths and bytes. Review other contents and move them aside if needed. An Ezra block without a manifest still blocks setup with `--force`. Remove only the confirmed Ezra block and keep any personal text.
3. Review the preview and rerun setup with the same options, omitting `--dry-run`. A second successful setup reports no changes.

If the process stops abruptly while creating a file, a `.ezra-*.tmp` entry in the destination directory can remain hard-linked to the published file. Setup rejects a destination with multiple hard links. Once setup has stopped, verify that both entries are regular files with the same device and inode. If they are, remove only the temporary entry and keep the destination file, then run the preview again.
